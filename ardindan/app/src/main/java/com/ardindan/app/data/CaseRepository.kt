package com.ardindan.app.data

import android.content.Context
import android.util.AtomicFile
import com.ardindan.app.model.CaseFile
import com.ardindan.app.model.CaseFlag
import com.ardindan.app.model.DeathPlace
import com.ardindan.app.model.HeirsLocation
import com.ardindan.app.model.TaskState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Dosyaları uygulamanın özel klasöründe tek bir JSON dosyasında tutar.
 * Hiçbir veri cihaz dışına gönderilmez.
 */
object CaseRepository {

    private var store: AtomicFile? = null
    private val io = Executors.newSingleThreadExecutor()
    private val state = MutableStateFlow<List<CaseFile>>(emptyList())

    val cases: StateFlow<List<CaseFile>> = state

    @Synchronized
    fun init(context: Context) {
        if (store != null) return
        val f = AtomicFile(File(context.applicationContext.filesDir, "cases.json"))
        store = f
        state.value = runCatching {
            if (f.baseFile.exists()) CaseJson.decode(String(f.readFully(), Charsets.UTF_8)) else emptyList()
        }.getOrDefault(emptyList())
    }

    fun get(id: String): CaseFile? = state.value.firstOrNull { it.id == id }

    fun newId(): String = UUID.randomUUID().toString()

    fun upsert(c: CaseFile) = mutate { list ->
        if (list.any { it.id == c.id }) list.map { if (it.id == c.id) c else it } else list + c
    }

    fun delete(id: String) = mutate { list -> list.filterNot { it.id == id } }

    fun updateTask(caseId: String, taskId: String, change: (TaskState) -> TaskState) = mutate { list ->
        list.map { c ->
            if (c.id != caseId) c else c.copy(tasks = c.tasks + (taskId to change(c.task(taskId))))
        }
    }

    fun toggleTask(caseId: String, taskId: String) = updateTask(caseId, taskId) {
        val done = !it.done
        it.copy(done = done, doneOn = if (done) LocalDate.now() else null)
    }

    fun toggleDoc(caseId: String, docId: String) = mutate { list ->
        list.map { c ->
            if (c.id != caseId) c
            else c.copy(readyDocs = if (docId in c.readyDocs) c.readyDocs - docId else c.readyDocs + docId)
        }
    }

    @Synchronized
    private fun mutate(change: (List<CaseFile>) -> List<CaseFile>) {
        val next = change(state.value)
        state.value = next
        val f = store ?: return
        val json = CaseJson.encode(next)
        io.execute { write(f, json) }
    }

    private fun write(f: AtomicFile, json: String) {
        val out = f.startWrite()
        try {
            out.write(json.toByteArray(Charsets.UTF_8))
            f.finishWrite(out)
        } catch (e: Exception) {
            f.failWrite(out)
        }
    }
}

internal object CaseJson {

    fun encode(list: List<CaseFile>): String {
        val arr = JSONArray()
        list.forEach { arr.put(toJson(it)) }
        return JSONObject().put("version", 1).put("cases", arr).toString()
    }

    fun decode(text: String): List<CaseFile> {
        val arr = JSONObject(text).optJSONArray("cases") ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i -> runCatching { fromJson(arr.getJSONObject(i)) }.getOrNull() }
    }

    private fun toJson(c: CaseFile): JSONObject {
        val tasks = JSONObject()
        c.tasks.forEach { (id, t) ->
            tasks.put(
                id,
                JSONObject()
                    .put("done", t.done)
                    .put("doneOn", t.doneOn?.toString() ?: "")
                    .put("note", t.note)
                    .put("assignee", t.assignee),
            )
        }
        return JSONObject()
            .put("id", c.id)
            .put("name", c.name)
            .put("deathDate", c.deathDate.toString())
            .put("learnedDate", c.learnedDate.toString())
            .put("deathPlace", c.deathPlace.name)
            .put("heirsLocation", c.heirsLocation.name)
            .put("flags", JSONArray(c.flags.map { it.name }))
            .put("readyDocs", JSONArray(c.readyDocs.toList()))
            .put("tasks", tasks)
            .put("createdAt", c.createdAt)
    }

    private fun fromJson(o: JSONObject): CaseFile {
        val death = LocalDate.parse(o.getString("deathDate"))
        val flags = o.optJSONArray("flags")?.let { a ->
            (0 until a.length()).mapNotNull { runCatching { CaseFlag.valueOf(a.getString(it)) }.getOrNull() }
        }.orEmpty().toSet()
        val docs = o.optJSONArray("readyDocs")?.let { a -> (0 until a.length()).map { a.getString(it) } }.orEmpty().toSet()
        val tasks = mutableMapOf<String, TaskState>()
        o.optJSONObject("tasks")?.let { t ->
            t.keys().forEach { key ->
                val s = t.getJSONObject(key)
                tasks[key] = TaskState(
                    done = s.optBoolean("done"),
                    doneOn = s.optString("doneOn").takeIf { it.isNotBlank() }?.let { LocalDate.parse(it) },
                    note = s.optString("note"),
                    assignee = s.optString("assignee"),
                )
            }
        }
        return CaseFile(
            id = o.getString("id"),
            name = o.optString("name"),
            deathDate = death,
            learnedDate = o.optString("learnedDate").takeIf { it.isNotBlank() }?.let { LocalDate.parse(it) } ?: death,
            deathPlace = runCatching { DeathPlace.valueOf(o.getString("deathPlace")) }.getOrDefault(DeathPlace.HOSPITAL),
            heirsLocation = runCatching { HeirsLocation.valueOf(o.getString("heirsLocation")) }.getOrDefault(HeirsLocation.TURKEY),
            flags = flags,
            tasks = tasks,
            readyDocs = docs,
            createdAt = o.optLong("createdAt", System.currentTimeMillis()),
        )
    }
}
