import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:firebase_core/firebase_core.dart'; // Importamos o Firebase Core
import 'package:rota_nexus/firebase_options.dart';

import 'app/routes/app_pages.dart';
import 'app/theme/app_theme.dart';

Future<void> main() async {
  // Garante que o motor do Flutter está 100% ligado
  WidgetsFlutterBinding.ensureInitialized();

  // ✅ A PEÇA QUE FALTAVA: Conecta nosso app ao projeto Firebase na nuvem
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);

  runApp(
    GetMaterialApp(
      title: "Rota Nexus",
      initialRoute: AppPages.INITIAL,
      getPages: AppPages.routes,
      theme: AppTheme.lightTheme,
      debugShowCheckedModeBanner: false,
    ),
  );
}
