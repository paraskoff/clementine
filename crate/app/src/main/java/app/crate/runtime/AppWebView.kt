package app.crate.runtime

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.util.Base64
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import app.crate.BuildConfig
import app.crate.MainActivity
import app.crate.data.AppInfo
import app.crate.data.AppRepository
import java.io.File

@SuppressLint("SetJavaScriptEnabled")
fun createAppWebView(context: MainActivity, app: AppInfo, repo: AppRepository): WebView {
    val root: File = repo.webRoot(app.id)
    val host = "${AppRepository.safeId(app.id)}.apps.local"
    val loader = WebViewAssetLoader.Builder()
        .setDomain(host)
        .addPathHandler("/", WebViewAssetLoader.InternalStoragePathHandler(context, root))
        .build()

    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

    return WebView(context).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.javaScriptCanOpenWindowsAutomatically = false
        settings.setSupportMultipleWindows(false)
        settings.loadsImagesAutomatically = true
        settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
        isFocusable = true
        isFocusableInTouchMode = true
        isClickable = true
        requestFocus()
        addJavascriptInterface(HubFileBridge(context), "AndroidHub")

        webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                if (filePathCallback == null || fileChooserParams == null) return false
                return context.showFilePicker(filePathCallback, fileChooserParams)
            }

            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                Log.d("Crate.WebView", "${message.messageLevel()}: ${message.message()} (${message.sourceId()}:${message.lineNumber()})")
                return true
            }
        }

        webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                loader.shouldInterceptRequest(request.url)

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: android.webkit.WebResourceError
            ) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame) {
                    Log.e("Crate.WebView", "Main-frame load failed for ${app.id}: ${error.description}")
                }
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                Log.d("Crate.WebView", "Loaded ${app.id}: $url")
                if (BuildConfig.DEBUG) {
                    view.evaluateJavascript("""(function(){
                        window.addEventListener('error', function(e){
                          console.error('[HubRuntime] window error:', e.message, e.filename, e.lineno);
                        });
                        window.addEventListener('unhandledrejection', function(e){
                          console.error('[HubRuntime] unhandled rejection:', e.reason);
                        });
                        document.addEventListener('click', function(e){
                          var t = e.target;
                          console.log('[HubRuntime] click:', t && (t.id || t.tagName), t && t.getAttribute && t.getAttribute('data-action'));
                        }, true);
                    })();""".trimIndent(), null)
                }
                view.evaluateJavascript(
                    """(function(){
                        if (window.__hubDownloadHook) return; window.__hubDownloadHook = true;
                        document.addEventListener('click', function(e) {
                          var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
                          if (!a || !a.href || !window.AndroidHub) return;
                          e.preventDefault();
                          fetch(a.href).then(function(r){return r.blob();}).then(function(blob){
                            var reader = new FileReader(); reader.onloadend = function(){
                              var b64 = String(reader.result).split(',')[1] || '';
                              window.AndroidHub.saveFile(a.download || 'download', blob.type || 'application/octet-stream', b64);
                            }; reader.readAsDataURL(blob);
                          }).catch(function(err){ console.error('Hub download failed', err); });
                        }, true);
                    })();""".trimIndent(), null
                )
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.host == host && uri.scheme == "https") return false
                if (uri.scheme == "https" || uri.scheme == "http" || uri.scheme == "mailto") {
                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                }
                return true
            }
        }
        loadUrl("https://$host/${app.entry.trimStart('/')}")
    }
}

private class HubFileBridge(private val activity: MainActivity) {
    @android.webkit.JavascriptInterface
    fun saveFile(fileName: String, mimeType: String, base64Content: String) {
        runCatching {
            require(base64Content.length <= 28_000_000) { "Export exceeds 20 MB" }
            val bytes = Base64.decode(base64Content, Base64.DEFAULT)
            require(bytes.size <= 20 * 1024 * 1024) { "Export exceeds 20 MB" }
            activity.saveSharedFile(fileName, mimeType, bytes)
        }.onFailure { Log.e("Crate", "Download bridge failed", it) }
    }
}
