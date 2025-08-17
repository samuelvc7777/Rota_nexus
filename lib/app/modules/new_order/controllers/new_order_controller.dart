import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:places_service/places_service.dart';
import 'package:rota_nexus/app/modules/home/models/pedido_model.dart';

enum FormaPagamento { indefinido, online, cartao, dinheiro, pix }

class NewOrderController extends GetxController {
  // ✅ SUAS VARIÁVEIS (MANTIDAS IGUAIS)
  final nomeClienteController = TextEditingController();
  final enderecoController = TextEditingController();
  final valorController = TextEditingController();
  final formaPagamento = FormaPagamento.indefinido.obs;
  final formKey = GlobalKey<FormState>();
  final isLoading = false.obs;
  late final PlacesService _placesService;
  final suggestions = <PlacesAutoCompleteResult>[].obs;
  final String _googleApiKey = "AIzaSyApgAHsLapR5jTlplkFylm72k-2rZaGePo";
  final String storeAddress =
      "Avenida josue de queiroz 570 - matozinhos sao joao del rei";

  // ✅ NOVOS: Controle de status da entrega
  final entregadorSolicitado = false.obs;
  final statusEntregador = ''.obs;

  @override
  void onInit() {
    super.onInit();
    _placesService = PlacesService();
    _placesService.initialize(apiKey: _googleApiKey);

    enderecoController.addListener(() {
      if (enderecoController.text.length > 2) {
        _buscarSugestoes(enderecoController.text);
      } else {
        suggestions.clear();
      }
    });
  }

  @override
  void onClose() {
    nomeClienteController.dispose();
    enderecoController.dispose();
    valorController.dispose();
    super.onClose();
  }

  void criarPedido() async {
    if (formaPagamento.value == FormaPagamento.indefinido) {
      Get.snackbar('Atenção', 'Por favor, selecione uma forma de pagamento.');
      return;
    }

    if (formKey.currentState!.validate()) {
      isLoading.value = true;

      try {
        // ✅ OBTER ID DO PEDIDO (MANTIDO IGUAL)
        final functions = FirebaseFunctions.instance;
        final callable = functions.httpsCallable('obterProximoIdPedido');
        final response = await callable.call();
        final idDiario = response.data['idDiario'];

        // ✅ CRIAR MODELO DO PEDIDO (MANTIDO IGUAL)
        final novoPedido = Pedido(
          idDiario: idDiario,
          nomeCliente: nomeClienteController.text,
          endereco: enderecoController.text,
          valor:
              double.tryParse(valorController.text.replaceAll(',', '.')) ?? 0.0,
          formaPagamento: formaPagamento.value.name,
          status: PedidoStatus.emPreparo,
          timestamp: Timestamp.now(),
        );

        // ✅ SALVAR PEDIDO (MANTIDO IGUAL)
        final firestore = FirebaseFirestore.instance;
        await firestore.collection('pedidos').add(novoPedido.toJson());

        // ✅ NOVA LÓGICA: SOLICITAR ENTREGADOR COM SISTEMA OTIMIZADO
        final resultadoEntregador = await _solicitarEntregadorOnline(
          restaurantName: "Loja do Samuel",
          value: novoPedido.valor.toString(),
          storeAddress: storeAddress,
          customerAddress: novoPedido.endereco,
        );

        // ✅ FEEDBACK BASEADO NO RESULTADO
        if (resultadoEntregador['success']) {
          Get.back();
          Get.snackbar(
            'Sucesso!',
            'Pedido #${idDiario} criado!\n${resultadoEntregador['message']}',
            backgroundColor: Colors.green,
            colorText: Colors.white,
            duration: Duration(seconds: 4),
          );
        } else {
          Get.back();
          Get.snackbar(
            'Pedido Criado',
            'Pedido #${idDiario} salvo, mas: ${resultadoEntregador['message']}',
            backgroundColor: Colors.orange,
            colorText: Colors.white,
            duration: Duration(seconds: 5),
          );
        }
      } on FirebaseFunctionsException catch (e) {
        Get.snackbar(
          'Erro na Função',
          e.message ?? 'Ocorreu um erro no servidor.',
          backgroundColor: Colors.red,
          colorText: Colors.white,
        );
      } catch (e) {
        Get.snackbar(
          'Erro Inesperado',
          'Não foi possível criar o pedido: $e',
          backgroundColor: Colors.red,
          colorText: Colors.white,
        );
      } finally {
        isLoading.value = false;
      }
    }
  }

  // ✅ NOVA FUNÇÃO: SOLICITAR ENTREGADOR COM SELEÇÃO DINÂMICA
  Future<Map<String, dynamic>> _solicitarEntregadorOnline({
    required String restaurantName,
    required String value,
    required String storeAddress,
    required String customerAddress,
  }) async {
    try {
      print('🚀 Solicitando entregador online...');
      entregadorSolicitado.value = true;
      statusEntregador.value = 'Buscando entregadores online...';

      // ✅ PRIMEIRO: VERIFICAR SE HÁ ENTREGADORES ONLINE
      final entregadoresOnline = await _verificarEntregadoresOnline();

      if (!entregadoresOnline['success'] || entregadoresOnline['count'] == 0) {
        statusEntregador.value = 'Nenhum entregador online';
        return {
          'success': false,
          'message':
              'Nenhum entregador disponível no momento. Tente novamente em alguns minutos.',
        };
      }

      print('✅ ${entregadoresOnline['count']} entregadores online encontrados');

      // ✅ CRIAR SOLICITAÇÃO DE ENTREGA (SEM TOKEN ESPECÍFICO)
      final deliveryRequestData = {
        'restaurantName': restaurantName,
        'value': value,
        'storeAddress': storeAddress,
        'customerAddress': customerAddress,
        'timestamp': FieldValue.serverTimestamp(),
        'status': 'pending',
        'createdBy': 'store_app',
      };

      // ✅ ADICIONAR À COLLECTION (TRIGGER AUTOMÁTICO DO CLOUD FUNCTION)
      final docRef = await FirebaseFirestore.instance
          .collection('delivery_requests')
          .add(deliveryRequestData);

      print('📄 Documento de entrega criado: ${docRef.id}');
      statusEntregador.value = 'Enviando para entregadores...';

      // ✅ AGUARDAR PROCESSAMENTO (5 segundos)
      await Future.delayed(Duration(seconds: 5));

      // ✅ VERIFICAR RESULTADO DO PROCESSAMENTO
      final resultado = await _verificarProcessamento(docRef.id);

      statusEntregador.value = resultado['success']
          ? 'Enviado com sucesso!'
          : 'Falha no envio';

      return resultado;
    } catch (e) {
      print('❌ Erro ao solicitar entregador: $e');
      statusEntregador.value = 'Erro na solicitação';
      return {'success': false, 'message': 'Erro interno: $e'};
    }
  }

  // ✅ NOVA FUNÇÃO: VERIFICAR ENTREGADORES ONLINE
  Future<Map<String, dynamic>> _verificarEntregadoresOnline() async {
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('checkOnlineDrivers')
          .call();

      return {
        'success': true,
        'count': result.data['count'] ?? 0,
        'drivers': result.data['drivers'] ?? [],
      };
    } catch (e) {
      print('❌ Erro ao verificar entregadores online: $e');
      return {'success': false, 'count': 0, 'error': e.toString()};
    }
  }

  // ✅ NOVA FUNÇÃO: VERIFICAR PROCESSAMENTO DA SOLICITAÇÃO
  Future<Map<String, dynamic>> _verificarProcessamento(String requestId) async {
    try {
      final doc = await FirebaseFirestore.instance
          .collection('delivery_requests')
          .doc(requestId)
          .get();

      if (doc.exists) {
        final data = doc.data()!;
        final status = data['status'] ?? 'unknown';

        switch (status) {
          case 'sent_to_drivers':
            final driversNotified = data['driversNotified'] ?? 0;
            final notificationsSent = data['notificationsSent'] ?? 0;
            return {
              'success': true,
              'requestId': requestId,
              'message':
                  'Enviado para $notificationsSent de $driversNotified entregadores online',
            };

          case 'no_drivers_available':
            return {
              'success': false,
              'requestId': requestId,
              'message': 'Nenhum entregador online no momento',
            };

          case 'pending':
            return {
              'success': true,
              'requestId': requestId,
              'message': 'Solicitação em processamento',
            };

          default:
            return {
              'success': false,
              'requestId': requestId,
              'message': 'Status desconhecido: $status',
            };
        }
      }

      return {'success': false, 'message': 'Documento não encontrado'};
    } catch (e) {
      return {'success': false, 'error': e.toString()};
    }
  }

  // ✅ NOVA FUNÇÃO: VERIFICAR STATUS EM TEMPO REAL (OPCIONAL)
  Stream<Map<String, dynamic>> acompanharStatusEntrega(String requestId) {
    return FirebaseFirestore.instance
        .collection('delivery_requests')
        .doc(requestId)
        .snapshots()
        .map((doc) {
          if (doc.exists) {
            final data = doc.data()!;
            return {
              'exists': true,
              'status': data['status'],
              'driversNotified': data['driversNotified'],
              'notificationsSent': data['notificationsSent'],
              'processedAt': data['processedAt'],
            };
          }
          return {'exists': false};
        });
  }

  // ✅ SUAS FUNÇÕES ORIGINAIS (MANTIDAS IGUAIS)
  void _buscarSugestoes(String input) async {
    final result = await _placesService.getAutoComplete(input);
    if (result.isNotEmpty) {
      suggestions.value = result;
    }
  }

  void selecionarEndereco(PlacesAutoCompleteResult suggestion) {
    enderecoController.text = suggestion.description ?? '';
    suggestions.clear();
    Get.focusScope?.unfocus();
  }

  void selecionarFormaPagamento(FormaPagamento forma) {
    formaPagamento.value = forma;
  }

  // ✅ NOVA FUNÇÃO: RETENTAR SOLICITAR ENTREGADOR
  Future<void> retentarSolicitacao() async {
    if (isLoading.value) return;

    isLoading.value = true;

    try {
      final resultado = await _solicitarEntregadorOnline(
        restaurantName: "Loja do Samuel",
        value: valorController.text,
        storeAddress: storeAddress,
        customerAddress: enderecoController.text,
      );

      if (resultado['success']) {
        Get.snackbar(
          'Sucesso!',
          resultado['message'],
          backgroundColor: Colors.green,
          colorText: Colors.white,
        );
      } else {
        Get.snackbar(
          'Tentativa Falhou',
          resultado['message'],
          backgroundColor: Colors.orange,
          colorText: Colors.white,
        );
      }
    } catch (e) {
      Get.snackbar(
        'Erro',
        'Erro ao retentar: $e',
        backgroundColor: Colors.red,
        colorText: Colors.white,
      );
    } finally {
      isLoading.value = false;
    }
  }

  // ✅ DEBUG: VERIFICAR SISTEMA
  Future<void> debugSistema() async {
    print('🔍 DEBUG: Verificando sistema...');

    final entregadores = await _verificarEntregadoresOnline();
    print('📊 Entregadores online: ${entregadores['count']}');

    if (entregadores['success'] && entregadores['drivers'] != null) {
      for (var driver in entregadores['drivers']) {
        print('👤 ${driver['name']} - ${driver['location']}');
      }
    }
  }
}
