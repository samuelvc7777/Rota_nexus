import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

// Classe final para evitar que seja estendida. Padrão profissional.
final class AppTheme {
  // Construtor privado para evitar que a classe seja instanciada.
  AppTheme._();

  // Nossas cores. Ter elas aqui centraliza a identidade da marca.
  static const Color _primaryColor = Color(
    0xFF0D47A1,
  ); // Um azul escuro e forte
  static const Color _accentColor = Color(
    0xFFFFAB00,
  ); // Um âmbar vibrante para destaque
  static const Color _lightBackgroundColor = Color(
    0xFFF5F5F5,
  ); // Cinza claro para o fundo

  // O tema claro (nosso tema principal)
  static final ThemeData lightTheme = ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    primaryColor: _primaryColor,
    scaffoldBackgroundColor: _lightBackgroundColor,

    // Define a fonte principal do app usando Google Fonts
    textTheme: GoogleFonts.poppinsTextTheme(),

    // Estilo do AppBar
    appBarTheme: const AppBarTheme(
      backgroundColor: _lightBackgroundColor,
      elevation: 0,
      centerTitle: true,
      iconTheme: IconThemeData(color: Colors.black87),
      titleTextStyle: TextStyle(
        color: Colors.black87,
        fontSize: 18,
        fontWeight: FontWeight.w600,
      ),
    ),

    // Estilo dos botões de filtro (SegmentedButton)
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: ButtonStyle(
        backgroundColor: WidgetStateProperty.resolveWith<Color>((states) {
          return states.contains(WidgetState.selected)
              ? _primaryColor
              : Colors.white;
        }),
        foregroundColor: WidgetStateProperty.resolveWith<Color>((states) {
          return states.contains(WidgetState.selected)
              ? Colors.white
              : _primaryColor;
        }),
        side: WidgetStateProperty.all<BorderSide>(
          BorderSide(color: Colors.grey.shade300),
        ),
        shape: WidgetStateProperty.all<OutlinedBorder>(const StadiumBorder()),
      ),
    ),

    // Estilo dos botões principais (ElevatedButton)
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: _primaryColor,
        foregroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
      ),
    ),

    // Estilo do botão flutuante
    floatingActionButtonTheme: const FloatingActionButtonThemeData(
      backgroundColor: _accentColor,
      foregroundColor: Colors.black,
    ),

    // Estilo dos cards
    cardTheme: CardThemeData(
      elevation: 2,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
    ),
  );

  // No futuro, podemos criar um tema escuro aqui também
  // static final ThemeData darkTheme = ThemeData(...);
}
