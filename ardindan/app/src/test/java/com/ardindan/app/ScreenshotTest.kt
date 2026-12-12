package com.ardindan.app

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.ardindan.app.data.CaseRepository
import com.ardindan.app.model.CaseFile
import com.ardindan.app.model.CaseFlag
import com.ardindan.app.model.TaskState
import com.ardindan.app.ui.CaseScreen
import com.ardindan.app.ui.HomeScreen
import com.ardindan.app.ui.SetupScreen
import com.ardindan.app.ui.TaskDetailScreen
import com.ardindan.app.ui.theme.ArdindanTheme
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.LocalDate

/**
 * Ekranları Robolectric üzerinde çizip PNG olarak kaydeder (emülatör gerekmez).
 * Çalıştırma: gradle testDebugUnitTest -Pscreenshots
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w400dp-h860dp-xxhdpi", application = android.app.Application::class)
class ScreenshotTest {

    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val dir: String get() = System.getProperty("ardindan.screenshotDir") ?: "build/screenshots"

    private val today = LocalDate.now()

    private val sample = CaseFile(
        id = "ornek",
        name = "Ahmet Yılmaz (babam)",
        deathDate = today.minusDays(26),
        flags = setOf(CaseFlag.INSURED, CaseFlag.PROPERTY, CaseFlag.VEHICLE, CaseFlag.DEBT_RISK),
        tasks = mapOf(
            "olum_belgesi" to TaskState(done = true, doneOn = today.minusDays(26)),
            "defin" to TaskState(done = true, doneOn = today.minusDays(25)),
            "dokunmayin" to TaskState(done = true, doneOn = today.minusDays(25)),
            "nufus_kontrol" to TaskState(done = true, doneOn = today.minusDays(20)),
            "banka_bildir" to TaskState(done = true, doneOn = today.minusDays(19)),
            "varlik_arastir" to TaskState(assignee = "Mehmet"),
            "veraset_ilami" to TaskState(assignee = "Ayşe"),
            "miras_ret" to TaskState(assignee = "Ayşe", note = "Risk Merkezi raporu bekleniyor. Avukat görüşmesi Pazartesi 14.00"),
        ),
        readyDocs = setOf("olum_belgesi", "muris_kimlik", "kimlik", "nufus_kayit", "defin_ruhsati"),
    )

    @Before
    fun setUp() {
        assumeTrue(System.getProperty("ardindan.screenshots") == "true")
        File(dir).mkdirs()
        CaseRepository.cases.value.forEach { CaseRepository.delete(it.id) }
        CaseRepository.upsert(sample)
    }

    private fun shot(name: String) = rule.onRoot().captureRoboImage("$dir/$name.png")

    @Test
    fun s1_welcome() {
        rule.setContent { ArdindanTheme { HomeScreen(emptyList(), {}, {}, {}, {}) } }
        shot("01_karsilama")
    }

    @Test
    fun s2_setup() {
        rule.setContent { ArdindanTheme { SetupScreen(existing = sample, onBack = {}, onSaved = {}, onDeleted = {}) } }
        shot("02_dosya_bilgileri")
    }

    @Test
    fun s3_home() {
        rule.setContent { ArdindanTheme { HomeScreen(listOf(sample), {}, {}, {}, {}) } }
        shot("03_dosyalar")
    }

    @Test
    fun s4_steps() {
        rule.setContent { ArdindanTheme { CaseScreen(CaseRepository.get("ornek")!!, {}, {}, {}) } }
        rule.onNodeWithText("Tamamlananları gizle").performClick()
        shot("04_adimlar")
    }

    @Test
    fun s5_deadlines() {
        rule.setContent { ArdindanTheme { CaseScreen(CaseRepository.get("ornek")!!, {}, {}, {}) } }
        rule.onNodeWithText("Süreler").performClick()
        shot("05_sureler")
    }

    @Test
    fun s6_docs() {
        rule.setContent { ArdindanTheme { CaseScreen(CaseRepository.get("ornek")!!, {}, {}, {}) } }
        rule.onNodeWithText("Belgeler").performClick()
        shot("06_belgeler")
    }

    @Test
    fun s7_shares() {
        rule.setContent { ArdindanTheme { CaseScreen(CaseRepository.get("ornek")!!, {}, {}, {}) } }
        rule.onNodeWithText("Paylar").performClick()
        // Eş + 2 sağ çocuk + çocuğu olan, kendisinden önce vefat etmiş bir çocuk
        repeat(2) { rule.onAllNodes(hasText("+")).onFirst().performClick() }
        rule.onNodeWithText("Kendisinden önce vefat etmiş, çocuğu olan bir çocuk ekle").performScrollTo().performClick()
        rule.onNodeWithText("1. zümreye göre paylar").performScrollTo()
        shot("07_paylar")
    }

    @Test
    fun s8_task() {
        rule.setContent { ArdindanTheme { TaskDetailScreen(CaseRepository.get("ornek")!!, "miras_ret", {}) } }
        shot("08_adim_detayi")
    }
}
