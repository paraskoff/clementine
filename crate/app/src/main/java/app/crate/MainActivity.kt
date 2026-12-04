package app.crate

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import app.crate.data.AppInfo
import app.crate.data.AppRepository
import app.crate.runtime.createAppWebView
import app.crate.ui.HubScreen

const val EXTRA_APP_ID = "app.crate.APP_ID"
private const val PREFS = "hub_preferences"
private const val PREF_DARK_THEME = "dark_theme"

class MainActivity : ComponentActivity() {
    private lateinit var repository: AppRepository
    private var requestedApp by mutableStateOf<String?>(null)
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingSaveBytes: ByteArray? = null

    private val savePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val bytes = pendingSaveBytes
        pendingSaveBytes = null
        val uri = result.data?.data
        if (result.resultCode == RESULT_OK && uri != null && bytes != null) {
            runCatching { contentResolver.openOutputStream(uri)?.use { it.write(bytes) } }
        }
    }

    private val filePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        pendingFileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data))
        pendingFileCallback = null
    }

    fun saveSharedFile(fileName: String, mimeType: String, bytes: ByteArray) {
        runOnUiThread {
            pendingSaveBytes = bytes
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = mimeType.ifBlank { "application/octet-stream" }
                putExtra(Intent.EXTRA_TITLE, fileName.substringAfterLast('/').take(120))
            }
            savePicker.launch(intent)
        }
    }

    fun showFilePicker(callback: ValueCallback<Array<Uri>>, params: WebChromeClient.FileChooserParams): Boolean {
        pendingFileCallback?.onReceiveValue(null)
        pendingFileCallback = callback
        return try {
            filePicker.launch(params.createIntent())
            true
        } catch (_: Exception) {
            pendingFileCallback = null
            callback.onReceiveValue(null)
            false
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Do not use immersive/fullscreen mode. Content explicitly respects system-bar insets.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = android.graphics.Color.TRANSPARENT
        window.navigationBarColor = android.graphics.Color.TRANSPARENT
        if (android.os.Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false

        repository = AppRepository(this)
        requestedApp = intent.getStringExtra(EXTRA_APP_ID)
        setContent {
            var darkTheme by remember {
                mutableStateOf(getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(PREF_DARK_THEME, true))
            }
            SideEffect {
                WindowInsetsControllerCompat(window, window.decorView).apply {
                    isAppearanceLightStatusBars = !darkTheme
                    isAppearanceLightNavigationBars = !darkTheme
                }
            }
            val colors = if (darkTheme) darkColorScheme(
                primary = Color(0xFF9DB7FF), secondary = Color(0xFFB8C7E8),
                background = Color(0xFF111318), surface = Color(0xFF191C22),
                onPrimary = Color(0xFF14264D), onSecondary = Color(0xFF202B40),
                onBackground = Color(0xFFE2E2E9), onSurface = Color(0xFFE2E2E9)
            ) else lightColorScheme(
                primary = Color(0xFF315FBD), secondary = Color(0xFF52627D),
                background = Color(0xFFF7F8FC), surface = Color(0xFFFFFFFF),
                onPrimary = Color.White, onSecondary = Color.White,
                onBackground = Color(0xFF191C22), onSurface = Color(0xFF191C22)
            )
            MaterialTheme(colorScheme = colors) {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    val appId = requestedApp
                    if (appId == null) {
                        HubScreen(
                            repository = repository,
                            darkTheme = darkTheme,
                            onToggleTheme = {
                                darkTheme = !darkTheme
                                getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(PREF_DARK_THEME, darkTheme).apply()
                            },
                            onOpenApp = { requestedApp = it }
                        )
                    } else {
                        val app = remember(appId) { repository.all().firstOrNull { it.id == appId } }
                        if (app == null) {
                            LaunchedEffect(appId) { requestedApp = null }
                        } else {
                            RuntimeScreen(app, repository, onClose = { requestedApp = null })
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        requestedApp = intent.getStringExtra(EXTRA_APP_ID)
    }
}

@Composable
private fun RuntimeScreen(app: AppInfo, repository: AppRepository, onClose: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val webView = remember(app.id) { createAppWebView(context as MainActivity, app, repository) }
    BackHandler(enabled = true) {
        if (webView.canGoBack()) webView.goBack() else onClose()
    }
    DisposableEffect(webView) { onDispose { webView.stopLoading(); webView.destroy() } }
    AndroidView(
        factory = { webView },
        // imePadding(): the window is edge-to-edge, so adjustResize does nothing; without this the keyboard
        // would draw over the page. With it the WebView shrinks and dialogs stay above the keyboard.
        modifier = Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()
    )
}
