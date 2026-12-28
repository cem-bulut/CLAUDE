# Web tarafı bu işlevleri adıyla çağırır.
-keepclassmembers class com.anadolurallisi.oyun.Kopru {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
