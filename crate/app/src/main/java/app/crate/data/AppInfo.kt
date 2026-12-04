package app.crate.data

data class AppInfo(
    val id: String,
    val name: String,
    val description: String = "",
    val version: String = "1.0.0",
    val entry: String = "index.html",
    val icon: String = "icon.png",
    val category: String = "Other",
    val favorite: Boolean = false,
    val updatedAt: Long = System.currentTimeMillis()
)
