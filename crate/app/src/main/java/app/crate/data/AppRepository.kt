package app.crate.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class AppRepository(private val context: Context) {
    private val root = File(context.filesDir, "hub").apply { mkdirs() }
    private val appsDir = File(root, "apps").apply { mkdirs() }
    private val registryFile = File(root, "apps.json")

    @Synchronized fun all(): List<AppInfo> {
        if (!registryFile.exists()) return emptyList()
        return try {
            val array = JSONArray(registryFile.readText())
            (0 until array.length()).mapNotNull { i ->
                val o = array.optJSONObject(i) ?: return@mapNotNull null
                AppInfo(
                    id = o.optString("id"), name = o.optString("name"),
                    description = o.optString("description"), version = o.optString("version", "1.0.0"),
                    entry = o.optString("entry", "index.html"), icon = o.optString("icon", "icon.png"), category = o.optString("category", "Other"),
                    favorite = o.optBoolean("favorite", false), updatedAt = o.optLong("updatedAt", 0L)
                ).takeIf { it.id.isNotBlank() && File(appsDir, it.id).isDirectory }
            }.sortedBy { it.name.lowercase() }
        } catch (_: Exception) { emptyList() }
    }

    @Synchronized fun save(app: AppInfo) {
        val current = all().associateBy { it.id }.toMutableMap()
        current[app.id] = app.copy(updatedAt = System.currentTimeMillis())
        write(current.values.toList())
    }

    @Synchronized fun remove(id: String, deleteFiles: Boolean) {
        val current = all().filterNot { it.id == id }
        write(current)
        if (deleteFiles) File(appsDir, id).deleteRecursively()
    }

    fun appRoot(id: String): File = File(appsDir, safeId(id))
    fun webRoot(id: String): File = File(appRoot(id), "www")
    fun appExists(id: String): Boolean = webRoot(id).isDirectory

    @Synchronized private fun write(apps: List<AppInfo>) {
        val array = JSONArray()
        apps.forEach { app ->
            array.put(JSONObject().apply {
                put("id", app.id); put("name", app.name); put("description", app.description)
                put("version", app.version); put("entry", app.entry); put("icon", app.icon); put("category", app.category)
                put("favorite", app.favorite); put("updatedAt", app.updatedAt)
            })
        }
        val temp = File(root, "apps.json.tmp")
        temp.writeText(array.toString(2))
        if (registryFile.exists()) registryFile.delete()
        check(temp.renameTo(registryFile)) { "Could not update app registry" }
    }

    companion object {
        fun safeId(raw: String): String = raw.lowercase().replace(Regex("[^a-z0-9-]"), "-")
            .trim('-').take(48).ifBlank { "html-app" }
        fun slug(raw: String): String = safeId(raw).replace(Regex("-+"), "-")
    }
}
