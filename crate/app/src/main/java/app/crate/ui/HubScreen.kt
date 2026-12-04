package app.crate.ui

import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.graphics.Bitmap
import java.io.ByteArrayOutputStream
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.WebStorage
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import app.crate.EXTRA_APP_ID
import app.crate.MainActivity
import app.crate.data.AppInfo
import app.crate.data.AppRepository
import app.crate.importer.AppImporter
import org.json.JSONObject
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HubScreen(
    repository: AppRepository,
    darkTheme: Boolean,
    onToggleTheme: () -> Unit,
    onOpenApp: (String) -> Unit
) {
    val context = LocalContext.current
    var apps by remember { mutableStateOf(repository.all()) }
    var message by remember { mutableStateOf<String?>(null) }
    var pendingUpdate by remember { mutableStateOf<String?>(null) }
    var pendingUri by remember { mutableStateOf<Uri?>(null) }
    var pendingDisplayName by remember { mutableStateOf("") }
    var editorTitle by remember { mutableStateOf("Register application") }
    var editorName by remember { mutableStateOf("") }
    var editorDescription by remember { mutableStateOf("") }
    var editorCategory by remember { mutableStateOf("Other") }
    var customIconBytes by remember { mutableStateOf<ByteArray?>(null) }
    var customIconName by remember { mutableStateOf<String?>(null) }
    var showEditor by remember { mutableStateOf(false) }
    var selectedForMenu by remember { mutableStateOf<AppInfo?>(null) }
    var confirmRemove by remember { mutableStateOf<AppInfo?>(null) }
    var preserveDataOnRemove by remember { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }

    fun refresh() { apps = repository.all() }
    val importPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            val displayName = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
                if (it.moveToFirst()) it.getString(0) else null
            } ?: "application.html"
            pendingUri = uri
            pendingDisplayName = displayName
            val existing = pendingUpdate?.let { id -> repository.all().firstOrNull { it.id == id } }
            editorTitle = if (existing == null) "Register application" else "Update ${existing.name}"
            editorName = existing?.name ?: displayName.substringBeforeLast('.').ifBlank { "HTML Application" }
            editorDescription = existing?.description.orEmpty()
            editorCategory = existing?.category ?: "Other"
            customIconBytes = null
            customIconName = null
            showEditor = true
        } else {
            pendingUpdate = null
        }
    }

    val iconPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) {
            runCatching {
                val raw = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    ?: error("Cannot read selected image")
                require(raw.size <= 5 * 1024 * 1024) { "Icon must be 5 MB or smaller" }
                val bitmap = BitmapFactory.decodeByteArray(raw, 0, raw.size)
                    ?: error("Selected file is not a supported image")
                ByteArrayOutputStream().use { output ->
                    bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
                    bitmap.recycle()
                    output.toByteArray()
                }
            }.onSuccess { bytes ->
                customIconBytes = bytes
                customIconName = "Custom icon selected"
            }.onFailure { message = "Icon selection failed: ${it.message}" }
        }
    }

    val exportPicker = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/zip")) { uri: Uri? ->
        val app = selectedForMenu
        if (uri != null && app != null) {
            runCatching { exportApp(context, repository, app, uri) }
                .onSuccess { message = "${app.name} exported" }
                .onFailure { message = "Export failed: ${it.message}" }
        }
        selectedForMenu = null
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Crate", fontWeight = FontWeight.Bold)
                        Text("Your offline application library", style = MaterialTheme.typography.labelSmall)
                    }
                },
                actions = {
                    IconButton(onClick = onToggleTheme) {
                        Icon(if (darkTheme) Icons.Default.LightMode else Icons.Default.DarkMode,
                            contentDescription = if (darkTheme) "Switch to light theme" else "Switch to dark theme")
                    }
                    IconButton(onClick = {
                        pendingUpdate = null
                        importPicker.launch(arrayOf("text/html", "application/zip", "application/x-zip-compressed", "*/*"))
                    }) { Icon(Icons.Default.Add, contentDescription = "Import application") }
                }
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = {
                    pendingUpdate = null
                    importPicker.launch(arrayOf("text/html", "application/zip", "application/x-zip-compressed", "*/*"))
                },
                icon = { Icon(Icons.Default.Add, null) }, text = { Text("Add application") }
            )
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).padding(horizontal = 16.dp)) {
            Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("${apps.size} applications", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.weight(1f))
                Text("Offline ready", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
            }
            if (apps.isEmpty()) {
                Column(Modifier.fillMaxWidth().weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Icon(Icons.Default.FolderOpen, null, Modifier.size(64.dp), tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.height(12.dp))
                    Text("Your library is empty", style = MaterialTheme.typography.titleLarge)
                    Text("Import a single HTML file or a ZIP package to get started.", style = MaterialTheme.typography.bodyMedium)
                }
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp), contentPadding = PaddingValues(bottom = 96.dp)) {
                    items(apps, key = { it.id }) { app ->
                        AppCard(app, onOpen = { onOpenApp(app.id) }, onMenu = { selectedForMenu = app })
                    }
                }
            }
        }
    }

    LaunchedEffect(message) {
        message?.let { snackbar.showSnackbar(it); message = null }
    }

    selectedForMenu?.let { app ->
        AlertDialog(
            onDismissRequest = { selectedForMenu = null },
            title = { Text(app.name) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    TextButton(onClick = { onOpenApp(app.id); selectedForMenu = null }) { Text("Open application") }
                    TextButton(onClick = {
                        editorTitle = "Edit application details"
                        editorName = app.name
                        editorDescription = app.description
                        editorCategory = app.category
                        pendingUri = null
                        pendingDisplayName = ""
                        pendingUpdate = app.id
                        customIconBytes = null
                        customIconName = null
                        showEditor = true
                        selectedForMenu = null
                    }) { Text("Edit name, description and icon") }
                    TextButton(onClick = {
                        val intent = Intent(context, MainActivity::class.java)
                            .putExtra(EXTRA_APP_ID, app.id).setAction(Intent.ACTION_VIEW)
                        val iconFile = File(repository.webRoot(app.id), app.icon)
                        val bitmap = if (iconFile.isFile) BitmapFactory.decodeFile(iconFile.absolutePath) else null
                        val shortcutIcon = bitmap?.let { IconCompat.createWithBitmap(it) }
                            ?: IconCompat.createWithResource(context, android.R.drawable.sym_def_app_icon)
                        val shortcut = ShortcutInfoCompat.Builder(context, "app-${app.id}")
                            .setShortLabel(app.name.take(10)).setLongLabel(app.name)
                            .setIcon(shortcutIcon).setIntent(intent).build()
                        val pinned = ShortcutManagerCompat.requestPinShortcut(context, shortcut, null)
                        message = if (pinned) "Home-screen shortcut request sent" else "Shortcut could not be pinned by this launcher"
                        selectedForMenu = null
                    }) { Text("Pin direct home-screen shortcut") }
                    TextButton(onClick = {
                        selectedForMenu = null
                        pendingUpdate = app.id
                        importPicker.launch(arrayOf("text/html", "application/zip", "application/x-zip-compressed", "*/*"))
                    }) { Text("Update from HTML / ZIP") }
                    TextButton(onClick = { exportPicker.launch("${app.id}.zip") }) { Text("Export application ZIP") }
                    TextButton(onClick = { confirmRemove = app; selectedForMenu = null }) {
                        Text("Remove application", color = MaterialTheme.colorScheme.error)
                    }
                }
            },
            confirmButton = { TextButton(onClick = { selectedForMenu = null }) { Text("Close") } }
        )
    }

    if (showEditor) {
        AlertDialog(
            onDismissRequest = { showEditor = false; pendingUri = null; pendingUpdate = null },
            title = { Text(editorTitle) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = editorName, onValueChange = { editorName = it }, label = { Text("Application name") }, singleLine = true)
                    OutlinedTextField(value = editorDescription, onValueChange = { editorDescription = it }, label = { Text("Description") }, minLines = 2)
                    OutlinedTextField(value = editorCategory, onValueChange = { editorCategory = it }, label = { Text("Category") }, singleLine = true)
                    OutlinedButton(onClick = { iconPicker.launch("image/*") }, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Default.Apps, null)
                        Spacer(Modifier.width(8.dp))
                        Text(customIconName ?: "Choose application icon")
                    }
                    Text(
                        if (pendingUri != null) "Source: $pendingDisplayName" else "Changes apply to the existing application.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    runCatching {
                        require(editorName.isNotBlank()) { "Application name cannot be empty" }
                        val uri = pendingUri
                        if (uri != null) {
                            AppImporter(context.contentResolver, repository).import(
                                uri = uri,
                                displayName = pendingDisplayName,
                                replaceId = pendingUpdate,
                                nameOverride = editorName,
                                descriptionOverride = editorDescription,
                                categoryOverride = editorCategory,
                                customIcon = customIconBytes
                            )
                        } else {
                            val id = requireNotNull(pendingUpdate) { "No application selected" }
                            val old = repository.all().firstOrNull { it.id == id } ?: error("Application no longer exists")
                            if (customIconBytes != null) File(repository.webRoot(id), "icon.png").writeBytes(customIconBytes!!)
                            val updated = old.copy(
                                name = editorName.trim(), description = editorDescription.trim(),
                                category = editorCategory.trim().ifBlank { "Other" },
                                icon = if (customIconBytes != null) "icon.png" else old.icon
                            )
                            repository.save(updated)
                            updated
                        }
                    }.onSuccess { app ->
                        message = "${app.name} saved"
                        refresh()
                        showEditor = false
                        pendingUri = null
                        pendingUpdate = null
                        customIconBytes = null
                    }.onFailure { message = "Could not save application: ${it.message}" }
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showEditor = false; pendingUri = null; pendingUpdate = null }) { Text("Cancel") }
            }
        )
    }

    confirmRemove?.let { app ->
        AlertDialog(
            onDismissRequest = { confirmRemove = null },
            title = { Text("Remove ${app.name}?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Remove the application files from the hub. Browser data can be retained for a later re-import or erased.")
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = preserveDataOnRemove, onCheckedChange = { preserveDataOnRemove = it })
                        Text("Preserve LocalStorage and IndexedDB")
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    ShortcutManagerCompat.disableShortcuts(context, listOf("app-${app.id}"), "Application removed")
                    repository.remove(app.id, true)
                    if (!preserveDataOnRemove) WebStorage.getInstance().deleteOrigin("https://${AppRepository.safeId(app.id)}.apps.local")
                    refresh(); confirmRemove = null; preserveDataOnRemove = false
                    message = "${app.name} removed"
                }) { Text("Remove", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { confirmRemove = null }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun AppCard(app: AppInfo, onOpen: () -> Unit, onMenu: () -> Unit) {
    Card(Modifier.fillMaxWidth().clickable(onClick = onOpen)) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            val iconFile = File(LocalContext.current.filesDir, "hub/apps/${app.id}/www/${app.icon}")
            val appBitmap = remember(app.id, app.updatedAt) {
                if (iconFile.isFile) BitmapFactory.decodeFile(iconFile.absolutePath)?.asImageBitmap() else null
            }
            Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.secondaryContainer, modifier = Modifier.size(52.dp)) {
                Box(contentAlignment = Alignment.Center) {
                    if (appBitmap != null) Image(bitmap = appBitmap, contentDescription = "${app.name} icon")
                    else Icon(Icons.Default.Apps, null, tint = MaterialTheme.colorScheme.onSecondaryContainer)
                }
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(app.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text(app.description.ifBlank { "${app.category} · Version ${app.version}" }, style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
            }
            IconButton(onClick = onMenu) { Icon(Icons.Default.MoreVert, contentDescription = "Application actions") }
        }
    }
}

private fun exportApp(context: Context, repo: AppRepository, app: AppInfo, destination: Uri) {
    val root = repo.webRoot(app.id)
    context.contentResolver.openOutputStream(destination)?.use { output ->
        ZipOutputStream(output).use { zip ->
            val manifest = JSONObject().apply {
                put("id", app.id); put("name", app.name); put("description", app.description)
                put("version", app.version); put("entry", app.entry); put("icon", app.icon); put("category", app.category)
            }
            zip.putNextEntry(ZipEntry("manifest.json")); zip.write(manifest.toString(2).toByteArray()); zip.closeEntry()
            root.walkTopDown().filter { it.isFile }.forEach { file ->
                val relative = file.relativeTo(root).invariantSeparatorsPath
                if (relative == "manifest.json") return@forEach
                zip.putNextEntry(ZipEntry(relative)); file.inputStream().use { it.copyTo(zip) }; zip.closeEntry()
            }
        }
    } ?: error("Cannot create export file")
}
