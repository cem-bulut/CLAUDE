package com.ardindan.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.ardindan.app.notify.Reminders
import com.ardindan.app.ui.AppRoot
import com.ardindan.app.ui.theme.ArdindanTheme

class MainActivity : ComponentActivity() {

    /** Bildirimden gelindiyse açılacak dosya. */
    private var pendingCaseId by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) consume(intent)
        setContent {
            ArdindanTheme {
                AppRoot(
                    openCaseId = pendingCaseId,
                    onOpened = { pendingCaseId = null },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        consume(intent)
    }

    override fun onResume() {
        super.onResume()
        // Uygulama açıkken de yaklaşan süreleri kontrol et.
        Reminders.check(this)
    }

    private fun consume(intent: Intent?) {
        pendingCaseId = intent?.getStringExtra(EXTRA_CASE_ID)
        intent?.removeExtra(EXTRA_CASE_ID)
    }

    companion object {
        const val EXTRA_CASE_ID = "caseId"
    }
}
