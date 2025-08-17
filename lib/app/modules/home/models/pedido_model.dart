import 'package:cloud_firestore/cloud_firestore.dart';

enum PedidoStatus { emPreparo, esperandoMotoboy, emRota, entregue }

class Pedido {
  String? id; // Este é o ID único do Firestore (ex: aBcDeFg123)
  final String idDiario; // ✅ NOSSA NOVA PLACA! (ex: '01', '02')
  final String nomeCliente;
  final String endereco;
  final double valor;
  final String formaPagamento;
  final PedidoStatus status;
  final Timestamp timestamp;

  Pedido({
    this.id,
    required this.idDiario,
    required this.nomeCliente,
    required this.endereco,
    required this.valor,
    required this.formaPagamento,
    required this.status,
    required this.timestamp,
  });

  Map<String, dynamic> toJson() {
    return {
      'idDiario': idDiario,
      'nomeCliente': nomeCliente,
      'endereco': endereco,
      'valor': valor,
      'formaPagamento': formaPagamento,
      'status': status.name,
      'timestamp': timestamp,
    };
  }

  factory Pedido.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final data = doc.data()!;
    return Pedido(
      id: doc.id,
      idDiario: data['idDiario'] ?? 'N/A',
      nomeCliente: data['nomeCliente'] ?? '',
      endereco: data['endereco'] ?? '',
      valor: (data['valor'] ?? 0.0).toDouble(),
      formaPagamento: data['formaPagamento'] ?? '',
      status: PedidoStatus.values.firstWhere(
        (e) => e.name == data['status'],
        orElse: () => PedidoStatus.emPreparo,
      ),
      timestamp: data['timestamp'] ?? Timestamp.now(),
    );
  }
}
