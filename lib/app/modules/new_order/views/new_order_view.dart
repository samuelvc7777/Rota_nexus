import 'package:flutter/material.dart';
import 'package:get/get.dart';
import '../controllers/new_order_controller.dart';

class NewOrderView extends GetView<NewOrderController> {
  const NewOrderView({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Novo Pedido Manual')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24.0),
        child: Form(
          key: controller.formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextFormField(
                controller: controller.nomeClienteController,
                decoration: const InputDecoration(
                  labelText: 'Nome do Cliente',
                  border: OutlineInputBorder(),
                ),
                validator: (v) =>
                    (v == null || v.isEmpty) ? 'Obrigatório' : null,
              ),
              const SizedBox(height: 16),

              // ✅ NOSSO CAMPO DE ENDEREÇO COM SUGESTÕES
              TextFormField(
                controller: controller.enderecoController,
                decoration: const InputDecoration(
                  labelText: 'Digite o Endereço de Entrega',
                  border: OutlineInputBorder(),
                ),
                validator: (v) =>
                    (v == null || v.isEmpty) ? 'Obrigatório' : null,
              ),
              // Lista de sugestões que aparece abaixo do campo
              Obx(() {
                if (controller.suggestions.isEmpty) {
                  return const SizedBox.shrink();
                }
                return ListView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: controller.suggestions.length,
                  itemBuilder: (context, index) {
                    final suggestion = controller.suggestions[index];
                    return ListTile(
                      title: Text(suggestion.description ?? ''),
                      onTap: () => controller.selecionarEndereco(suggestion),
                    );
                  },
                );
              }),

              const SizedBox(height: 16),
              TextFormField(
                controller: controller.valorController,
                decoration: const InputDecoration(
                  labelText: 'Valor a Cobrar (R\$)',
                  border: OutlineInputBorder(),
                ),
                keyboardType: TextInputType.number,
                validator: (v) =>
                    (v == null || v.isEmpty) ? 'Obrigatório' : null,
              ),
              const SizedBox(height: 24),
              Text(
                'Forma de Pagamento',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              Obx(
                () => Wrap(
                  spacing: 8.0,
                  children: FormaPagamento.values
                      .where((f) => f != FormaPagamento.indefinido)
                      .map((forma) {
                        return ChoiceChip(
                          label: Text(forma.name.capitalizeFirst ?? ''),
                          selected: controller.formaPagamento.value == forma,
                          onSelected: (_) =>
                              controller.selecionarFormaPagamento(forma),
                        );
                      })
                      .toList(),
                ),
              ),
              const SizedBox(height: 32),
              // ✅ BOTÃO INTELIGENTE QUE MOSTRA O LOADING
              Obx(() {
                if (controller.isLoading.value) {
                  // Se estiver carregando, mostra o indicador de progresso
                  return const Center(child: CircularProgressIndicator());
                }
                // Se não, mostra o botão normal
                return SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: controller.criarPedido,
                    child: const Text('Criar e Chamar Entregador'),
                  ),
                );
              }),
            ],
          ),
        ),
      ),
    );
  }
}
