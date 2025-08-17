import 'package:cloud_firestore/cloud_firestore.dart'; // ✅ IMPORTAMOS O FIRESTORE
import 'package:get/get.dart';
import 'package:rota_nexus/app/modules/home/models/pedido_model.dart';

class HomeController extends GetxController {
  final allPedidos = <Pedido>[].obs;
  final selectedStatus = PedidoStatus.emPreparo.obs;

  @override
  void onInit() {
    super.onInit();
    // ✅ AGORA VAMOS ESCUTAR OS PEDIDOS DE VERDADE!
    _fetchPedidosFromFirestore();
  }

  List<Pedido> get filteredPedidos {
    return allPedidos
        .where((pedido) => pedido.status == selectedStatus.value)
        .toList();
  }

  void changeStatus(PedidoStatus newStatus) {
    selectedStatus.value = newStatus;
  }

  // ✅ MÉTODO NOVO E TURBINADO!
  void _fetchPedidosFromFirestore() {
    FirebaseFirestore.instance
        .collection('pedidos')
        .orderBy('timestamp', descending: true) // Ordena pelos mais novos
        .snapshots() // Isso aqui fica "escutando" as mudanças em tempo real!
        .listen((snapshot) {
          // Para cada documento que o Firestore mandar, a gente usa nosso
          // Pedido.fromFirestore para criar um objeto Pedido.
          final pedidosFromDb = snapshot.docs
              .map((doc) => Pedido.fromFirestore(doc))
              .toList();
          allPedidos.assignAll(pedidosFromDb);
        });
  }
}
