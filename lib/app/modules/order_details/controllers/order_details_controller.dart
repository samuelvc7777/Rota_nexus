import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:rota_nexus/app/modules/home/models/pedido_model.dart';
import 'package:geocoding/geocoding.dart';

class OrderDetailsController extends GetxController {
  final pedido = Rxn<Pedido>();
  final markers = <Marker>{}.obs;
  // ✅ MUDANÇA 1: Estado para controlar o carregamento do mapa
  final isMapReady = false.obs;

  late CameraPosition initialCameraPosition;

  final LatLng localizacaoLoja = const LatLng(
    -21.129919460405333,
    -44.23795858850447,
  );
  final String nomeLoja = "Rota Nexus - Central";

  BitmapDescriptor? iconeLoja;
  BitmapDescriptor? iconeCliente;

  @override
  void onInit() {
    super.onInit();
    final arguments = Get.arguments;
    if (arguments is Pedido) {
      pedido.value = arguments;
      // Define uma posição inicial padrão
      initialCameraPosition = const CameraPosition(
        target: LatLng(-21.129919460405333, -44.23795858850447),
        zoom: 12,
      );
      // ✅ Inicia o processo de carregar tudo na ordem certa
      _initializeMap();
    }
  }

  Future<void> _initializeMap() async {
    // Garante que o motor tá 100% ligado antes de qualquer coisa
    WidgetsFlutterBinding.ensureInitialized();
    // Dá um tempinho para a "gasolina" (fontes) chegar no motor
    await Future.delayed(const Duration(milliseconds: 50));

    await _desenharIcones();
    await _prepararMarcadores();

    // ✅ Só depois que TUDO está pronto, a gente avisa a tela para mostrar o mapa
    isMapReady.value = true;
  }

  Future<BitmapDescriptor> _bitmapDescriptorFromIconData(
    IconData iconData,
    Color color,
  ) async {
    final PictureRecorder pictureRecorder = PictureRecorder();
    final Canvas canvas = Canvas(pictureRecorder);
    final Paint paint = Paint()..color = color;
    const double size = 120.0;

    canvas.drawCircle(Offset(size / 2, size / 2), size / 2.0, paint);

    TextPainter textPainter = TextPainter(textDirection: TextDirection.ltr);
    textPainter.text = TextSpan(
      text: String.fromCharCode(iconData.codePoint),
      style: TextStyle(
        fontSize: 70.0,
        fontFamily: 'MaterialIcons',
        color: Colors.white,
      ),
    );
    textPainter.layout();
    textPainter.paint(
      canvas,
      Offset(
        size / 2 - textPainter.width / 2,
        size / 2 - textPainter.height / 2,
      ),
    );

    final img = await pictureRecorder.endRecording().toImage(
      size.toInt(),
      size.toInt(),
    );
    final data = await img.toByteData(format: ImageByteFormat.png);
    return BitmapDescriptor.fromBytes(data!.buffer.asUint8List());
  }

  Future<void> _desenharIcones() async {
    iconeLoja = await _bitmapDescriptorFromIconData(
      Icons.storefront,
      const Color(0xFF0D47A1),
    );
    iconeCliente = await _bitmapDescriptorFromIconData(
      Icons.person_pin_circle,
      Colors.red.shade700,
    );
  }

  Future<void> _prepararMarcadores() async {
    try {
      markers.add(
        Marker(
          markerId: const MarkerId('loja'),
          position: localizacaoLoja,
          infoWindow: InfoWindow(title: nomeLoja, snippet: 'Ponto de Partida'),
          icon: iconeLoja!,
        ),
      );

      final enderecoPedido = pedido.value!.endereco;
      List<Location> locations = await locationFromAddress(enderecoPedido);
      if (locations.isNotEmpty) {
        final LatLng localizacaoPedido = LatLng(
          locations.first.latitude,
          locations.first.longitude,
        );

        markers.add(
          Marker(
            markerId: const MarkerId('pedido'),
            position: localizacaoPedido,
            infoWindow: InfoWindow(
              title: 'Cliente: ${pedido.value!.nomeCliente}',
              snippet: enderecoPedido,
            ),
            icon: iconeCliente!,
          ),
        );

        // A gente só atualiza a posição da câmera, não recria ela
        initialCameraPosition = CameraPosition(
          target: LatLng(
            (localizacaoLoja.latitude + localizacaoPedido.latitude) / 2,
            (localizacaoLoja.longitude + localizacaoPedido.longitude) / 2,
          ),
          zoom: 12,
        );
      }
    } catch (e) {
      Get.snackbar(
        'Erro no Mapa',
        'Não foi possível localizar o endereço do pedido.',
      );
    }
  }
}
