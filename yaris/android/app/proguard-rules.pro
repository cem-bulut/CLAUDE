# Web tarafı bu işlevleri adıyla çağırır.
-keepclassmembers class com.yelme.anadolurallisi.Kopru {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
