package org.khelsetu.athlete

import android.content.Context
import androidx.room.*
import androidx.work.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

@Entity
data class Draft(@PrimaryKey val id: String, val owner: String, val body: String, val problem: String = "")
@Dao
interface QueueDao {
    @Insert suspend fun put(draft: Draft)
    @Query("SELECT * FROM Draft WHERE owner=:owner") fun observe(owner: String): Flow<List<Draft>>
    @Query("SELECT * FROM Draft WHERE owner=:owner AND problem=''") suspend fun ready(owner: String): List<Draft>
    @Query("DELETE FROM Draft WHERE id=:id") suspend fun remove(id: String)
    @Query("UPDATE Draft SET problem=:problem WHERE id=:id") suspend fun flag(id: String, problem: String)
}
@Database(entities=[Draft::class], version=1, exportSchema=false)
abstract class LocalStore : RoomDatabase() {
    abstract fun queue(): QueueDao
}
object Store {
    private var instance: LocalStore? = null
    @Synchronized fun queue(c: Context) = (instance ?: Room.databaseBuilder(c.applicationContext,
        LocalStore::class.java,"drafts.db").build().also { instance=it }).queue()
    fun prefs(c: Context) = c.getSharedPreferences("pilot",Context.MODE_PRIVATE)
    fun sync(c: Context, owner: String) {
        val request=OneTimeWorkRequestBuilder<UploadWorker>()
            .setInputData(workDataOf("owner" to owner))
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
        WorkManager.getInstance(c).enqueueUniqueWork("sync-$owner",ExistingWorkPolicy.APPEND_OR_REPLACE,request)
    }
}
class Rejected(val code: Int, message: String) : Exception(message)
suspend fun request(token: String, body: String?=null) = withContext(Dispatchers.IO) {
    val conn=URL(BuildConfig.API_URL+"/api").openConnection() as HttpURLConnection
    try {
        conn.connectTimeout=8000
        conn.readTimeout=15000
        conn.instanceFollowRedirects=false
        conn.setRequestProperty("X-KhelSetu-View","summary")
        if(token.isNotBlank()) conn.setRequestProperty("Authorization","Bearer $token")
        if(body!=null) {
            conn.requestMethod="POST"
            conn.doOutput=true
            conn.setRequestProperty("Content-Type","application/json")
            conn.outputStream.use { it.write(body.toByteArray()) }
        }
        val code=conn.responseCode
        if(code !in 200..299) {
            val message=runCatching { JSONObject(conn.errorStream.bufferedReader().use { it.readText() }).optString("error") }.getOrNull()
            throw Rejected(code,message?.takeIf { it.isNotEmpty() } ?: "Sign in again")
        }
        JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
    } finally { conn.disconnect() }
}
class UploadWorker(c: Context, params: WorkerParameters): CoroutineWorker(c,params) {
    override suspend fun doWork(): Result {
        val c=applicationContext
        val owner=inputData.getString("owner") ?: return Result.failure()
        val prefs=Store.prefs(c)
        val queue=Store.queue(c)
        for(draft in queue.ready(owner)) {
            if(prefs.getString("owner",null)!=owner) return Result.success()
            val token=prefs.getString("token",null) ?: return Result.success()
            try {
                val data=request(token,draft.body)
                if(data.getJSONObject("profile").getString("id")==owner && prefs.getString("owner",null)==owner)
                    prefs.edit().putString("dashboard:$owner",data.toString()).apply()
                queue.remove(draft.id)
            } catch(e: Rejected) {
                if(e.code>=500 || e.code==429) return Result.retry()
                if(e.code==401) return Result.success()
                queue.flag(draft.id,e.message ?: "Could not submit")
            } catch(e: java.io.IOException) { return Result.retry() }
        }
        return Result.success()
    }
}
