import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:rota_nexus/app/modules/home/models/pedido_model.dart';
import 'package:rota_nexus/app/modules/home/widgets/pedido_card.dart';
import 'package:rota_nexus/app/routes/app_pages.dart';
import '../controllers/home_controller.dart';

class HomeView extends GetView<HomeController> {
  const HomeView({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    // Não precisamos mais definir cores aqui! O tema cuida disso.
    return Scaffold(
      appBar: AppBar(title: const Text('Rota Nexus - Central')),
      // O Scaffold já pega a cor de fundo do tema.
      body: Column(
        children: [
          // O Container branco para os filtros agora é parte do tema.
          Container(
            color: Colors.white,
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.all(16.0),
              child: Obx(
                () => SegmentedButton<PedidoStatus>(
                  segments: const <ButtonSegment<PedidoStatus>>[
                    ButtonSegment(
                      value: PedidoStatus.emPreparo,
                      label: Text('Preparo'),
                      icon: Icon(Icons.soup_kitchen),
                    ),
                    ButtonSegment(
                      value: PedidoStatus.esperandoMotoboy,
                      label: Text('Aguardando'),
                      icon: Icon(Icons.motorcycle),
                    ),
                    ButtonSegment(
                      value: PedidoStatus.emRota,
                      label: Text('Em Rota'),
                      icon: Icon(Icons.local_shipping),
                    ),
                    ButtonSegment(
                      value: PedidoStatus.entregue,
                      label: Text('Entregues'),
                      icon: Icon(Icons.check_circle),
                    ),
                  ],
                  selected: <PedidoStatus>{controller.selectedStatus.value},
                  onSelectionChanged: (Set<PedidoStatus> newSelection) {
                    controller.changeStatus(newSelection.first);
                  },
                  // Não precisamos mais de 'style' aqui! O tema já aplicou o estilo.
                ),
              ),
            ),
          ),
          const Divider(height: 1, thickness: 1),

          Expanded(
            child: Obx(() {
              if (controller.filteredPedidos.isEmpty) {
                return const Center(child: Text('Nenhum pedido neste status.'));
              }
              return ListView.builder(
                padding: const EdgeInsets.only(top: 8),
                itemCount: controller.filteredPedidos.length,
                itemBuilder: (context, index) {
                  final pedido = controller.filteredPedidos[index];
                  // ✅ AGORA A GENTE SÓ PASSA O OBJETO 'PEDIDO'. SIMPLES E EFICIENTE.
                  return PedidoCard(pedido: pedido);
                },
              );
            }),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () {
          // ✅ A MÁGICA ACONTECE AQUI!
          Get.toNamed(Routes.NEW_ORDER);
        },
        child: const Icon(Icons.add),
      ),
    );
  }
}
