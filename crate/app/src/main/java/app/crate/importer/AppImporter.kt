package app.crate.importer

import android.content.ContentResolver
import android.net.Uri
import app.crate.data.AppInfo
import app.crate.data.AppRepository
import org.json.JSONObject
import java.io.File
import java.io.InputStream
import java.util.zip.ZipInputStream

class AppImporter(private val resolver: ContentResolver, private val repo: AppRepository) {
    fun import(
        uri: Uri,
        displayName: String?,
        replaceId: String? = null,
        nameOverride: String? = null,
        descriptionOverride: String? = null,
        categoryOverride: String? = null,
        customIcon: ByteArray? = null
    ): AppInfo {
        val fileName = (displayName ?: "application.html").substringAfterLast('/')
        val isZip = fileName.endsWith(".zip", true)
        val suggestedName = fileName.substringBeforeLast('.').ifBlank { "HTML Application" }
        val id = replaceId?.let(AppRepository::safeId) ?: uniqueId(AppRepository.slug(suggestedName))
        val target = repo.appRoot(id)
        val staging = File(target.parentFile, "$id.importing")
        staging.deleteRecursively(); staging.mkdirs()
        val www = File(staging, "www").apply { mkdirs() }
        try {
            resolver.openInputStream(uri).use { input ->
                requireNotNull(input) { "Cannot open selected file" }
                if (isZip) extractZip(input, www)
                else File(www, "index.html").outputStream().use { out -> input.copyTo(out) }
            }
            val manifestFile = File(www, "manifest.json")
            val manifest = if (manifestFile.exists()) JSONObject(manifestFile.readText()) else JSONObject()
            val entry = manifest.optString("entry", "index.html").ifBlank { "index.html" }
            val entryFile = File(www, entry).canonicalFile
            require(entryFile.path.startsWith(www.canonicalPath + File.separator)) { "Invalid entry path" }
            require(entryFile.isFile) { "The package must contain $entry" }

            val iconPath = if (customIcon != null) "icon.png" else manifest.optString("icon", "icon.png")
            if (customIcon != null) {
                require(customIcon.size <= 5 * 1024 * 1024) { "Icon must be 5 MB or smaller" }
                File(www, "icon.png").writeBytes(customIcon)
            }
            val iconFile = File(www, iconPath).canonicalFile
            require(iconFile.path.startsWith(www.canonicalPath + File.separator)) { "Invalid icon path" }

            val name = nameOverride?.trim().orEmpty().ifBlank {
                manifest.optString("name", suggestedName).ifBlank { suggestedName }
            }
            val description = descriptionOverride?.trim()?.takeIf { it.isNotEmpty() }
                ?: manifest.optString("description", "")
            val category = categoryOverride?.trim()?.takeIf { it.isNotEmpty() }
                ?: manifest.optString("category", "Other")
            val info = AppInfo(
                id = id, name = name, description = description,
                version = manifest.optString("version", "1.0.0"), entry = entry,
                icon = iconPath, category = category
            )

            val previous = File(target.parentFile, "$id.previous")
            previous.deleteRecursively()
            if (target.exists()) check(target.renameTo(previous)) { "Could not stage existing application" }
            if (!staging.renameTo(target)) {
                if (previous.exists()) previous.renameTo(target)
                error("Could not install application files")
            }
            try {
                repo.save(info)
            } catch (e: Exception) {
                target.deleteRecursively()
                if (previous.exists()) previous.renameTo(target)
                throw e
            }
            previous.deleteRecursively()
            return info
        } catch (e: Exception) {
            staging.deleteRecursively()
            throw e
        }
    }

    private fun uniqueId(base: String): String {
        var candidate = base
        var n = 2
        while (repo.appRoot(candidate).exists()) candidate = "$base-${n++}"
        return candidate
    }

    private fun extractZip(input: InputStream, destination: File) {
        var total = 0L
        var count = 0
        ZipInputStream(input.buffered()).use { zip ->
            while (true) {
                val entry = zip.nextEntry ?: break
                count++
                require(count <= 2000) { "ZIP contains too many entries" }
                val out = File(destination, entry.name).canonicalFile
                require(out.path.startsWith(destination.canonicalPath + File.separator) || out == destination) {
                    "Unsafe ZIP path: ${entry.name}"
                }
                if (entry.isDirectory) out.mkdirs() else {
                    out.parentFile?.mkdirs()
                    out.outputStream().buffered().use { output ->
                        val buffer = ByteArray(8192)
                        while (true) {
                            val read = zip.read(buffer)
                            if (read < 0) break
                            total += read
                            require(total <= 100L * 1024L * 1024L) { "ZIP expands beyond 100 MB" }
                            output.write(buffer, 0, read)
                        }
                    }
                }
                zip.closeEntry()
            }
        }
        require(File(destination, "index.html").exists() || File(destination, "manifest.json").exists()) {
            "ZIP must contain index.html or a manifest.json with an entry file"
        }
    }
}
