# google_mlkit_text_recognition は日本語以外(中国語/韓国語/デーバナーガリー)の
# 認識ライブラリも参照しているが、このアプリでは日本語のみを使うため
# それらは依存に含めていない。R8が「Missing class」として失敗するのを防ぐ。
-dontwarn com.google.mlkit.vision.text.chinese.**
-dontwarn com.google.mlkit.vision.text.devanagari.**
-dontwarn com.google.mlkit.vision.text.korean.**

# ML Kitのテキスト認識オプションはリフレクション経由で解決されるため保持する。
-keep class com.google.mlkit.vision.text.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_text_common.** { *; }
