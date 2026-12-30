package org.khelsetu.athlete

import org.junit.Assert.*
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

class PacketTest {
    private val pose=List(33){Joint(.25f,.5f,1f)}
    @Test fun packetMatchesPythonLayout(){
        val packet=Motion.pack(640,480,List(90){Frame(it*67,pose)})
        assertEquals(15222,packet.size)
        val buf=ByteBuffer.wrap(packet).order(ByteOrder.LITTLE_ENDIAN)
        assertEquals("ONOA",String(packet,0,4))
        assertEquals(90,buf.getShort(10).toInt())
        assertEquals(16384,buf.getShort(16).toInt())
        assertEquals(67,buf.getInt(12+169))
    }
    @Test(expected=IllegalArgumentException::class)
    fun repeatedTimeIsInvalid(){Motion.pack(640,480,List(2){Frame(0,pose)})}
}
