import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:rota_nexus/app/modules/home/models/pedido_model.dart';
import 'package:rota_nexus/app/routes/app_pages.dart';

class PedidoCard extends StatelessWidget {
  final Pedido pedido;

  const PedidoCard({Key? key, required this.pedido}) : super(key: key);

  void _navigateToDetails() {
    Get.toNamed(Routes.ORDER_DETAILS, arguments: pedido);
  }

  Widget _buildActionButton(BuildContext context) {
    String buttonText;
    Color buttonColor;
    VoidCallback? onPressed = _navigateToDetails;

    switch (pedido.status) {
      case PedidoStatus.emPreparo:
        buttonText = 'Chamar Entregador';
        buttonColor = Theme.of(context).primaryColor;
        onPressed = () {
          /* TODO: Lógica para chamar o motoboy */
        };
        break;
      case PedidoStatus.esperandoMotoboy:
        buttonText = 'Aguardando...';
        buttonColor = Colors.orange;
        onPressed = null;
        break;
      case PedidoStatus.emRota:
      case PedidoStatus.entregue:
        buttonText = 'Ver Detalhes';
        buttonColor = Colors.grey.shade600;
        break;
    }

    return ElevatedButton(
      onPressed: onPressed,
      style: ElevatedButton.styleFrom(
        backgroundColor: buttonColor,
        foregroundColor: Colors.white,
        shape: const StadiumBorder(),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      ),
      child: Text(buttonText),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: _navigateToDetails,
        child: Padding(
          padding: const EdgeInsets.all(16.0),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      // ✅ AQUI ESTÁ A MUDANÇA!
                      // Trocamos o ID feio do Firestore pela nossa "placa" numérica do dia.
                      'Pedido #${pedido.idDiario}',
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Cliente: ${pedido.nomeCliente}',
                      style: TextStyle(color: Colors.grey[600]),
                    ),
                  ],
                ),
              ),
              _buildActionButton(context),
            ],
          ),
        ),
      ),
    );
  }
}
