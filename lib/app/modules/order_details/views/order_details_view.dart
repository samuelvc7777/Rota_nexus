import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import '../controllers/order_details_controller.dart';

class OrderDetailsView extends GetView<OrderDetailsController> {
  const OrderDetailsView({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Obx(
          () => Text(
            'Detalhes do Pedido #${controller.pedido.value?.idDiario ?? ''}',
          ),
        ),
      ),
      body: Obx(() {
        // Mostra um loading geral enquanto o mapa e os dados carregam

        if (controller.pedido.value == null) {
          return const Center(child: Text('Pedido não encontrado.'));
        }

        final pedido = controller.pedido.value!;
        return Column(
          children: [
            // ✅ AQUI ENTRA O MAPA DE VERDADE!
            Expanded(
              flex: 3, // O mapa ocupa mais espaço
              // ✅ MUDANÇA FINAL: A GENTE SÓ MOSTRA O MAPA QUANDO ELE ESTIVER 100% PRONTO
              child: Obx(() {
                if (!controller.isMapReady.value) {
                  // Enquanto não estiver pronto, mostra um loading
                  return const Center(child: CircularProgressIndicator());
                }
                // Quando estiver pronto, mostra o mapa!
                return GoogleMap(
                  initialCameraPosition: controller.initialCameraPosition,
                  markers: controller.markers,
                  myLocationButtonEnabled: false,
                );
              }),
            ),
            // Detalhes do pedido abaixo do mapa
            Expanded(
              flex: 2, // Os detalhes ocupam menos espaço
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(16.0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Cliente',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const Divider(),
                    ListTile(
                      leading: const Icon(Icons.person_outline),
                      title: Text(pedido.nomeCliente),
                    ),
                    ListTile(
                      leading: const Icon(Icons.location_on_outlined),
                      title: Text(pedido.endereco),
                      subtitle: const Text('Endereço de Entrega'),
                    ),
                    const SizedBox(height: 24),
                    Text(
                      'Pagamento',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const Divider(),
                    ListTile(
                      leading: const Icon(Icons.pix),
                      title: Text(
                        'Pago via ${pedido.formaPagamento.capitalizeFirst}',
                      ),
                      subtitle: Text('R\$ ${pedido.valor.toStringAsFixed(2)}'),
                    ),
                  ],
                ),
              ),
            ),
          ],
        );
      }),
    );
  }
}
