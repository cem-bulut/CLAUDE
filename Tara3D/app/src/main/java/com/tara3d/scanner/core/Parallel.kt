package com.tara3d.scanner.core

import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

/**
 * Minimal work-sharing parallel loop. The calling thread takes part in the work, so nested or
 * concurrent calls cannot deadlock: in the worst case the caller does all chunks itself.
 */
object Parallel {
    val threads: Int = Runtime.getRuntime().availableProcessors().coerceIn(1, 8)

    private val inPool = ThreadLocal<Boolean>()

    private val pool: ExecutorService = Executors.newFixedThreadPool(threads) { r ->
        Thread({ inPool.set(true); r.run() }, "tara3d-worker").apply { isDaemon = true }
    }

    /** Runs [body] over sub-ranges of [start, end). Blocks until every chunk is done. */
    fun forRange(start: Int, end: Int, minChunk: Int = 1, body: (from: Int, to: Int) -> Unit) {
        val n = end - start
        if (n <= 0) return
        val chunkCount = minOf(threads * 4, maxOf(1, n / maxOf(1, minChunk)))
        if (chunkCount <= 1 || threads == 1 || inPool.get() == true) {
            body(start, end)
            return
        }
        val chunkSize = (n + chunkCount - 1) / chunkCount
        val next = AtomicInteger(0)
        val error = AtomicReference<Throwable?>(null)
        val work = Runnable {
            while (error.get() == null) {
                val c = next.getAndIncrement()
                if (c >= chunkCount) break
                val from = start + c * chunkSize
                val to = minOf(end, from + chunkSize)
                if (from >= to) break
                try {
                    body(from, to)
                } catch (t: Throwable) {
                    error.compareAndSet(null, t)
                }
            }
        }
        val helpers = minOf(threads - 1, chunkCount - 1)
        val latch = CountDownLatch(helpers)
        repeat(helpers) {
            pool.execute {
                try { work.run() } finally { latch.countDown() }
            }
        }
        work.run()
        latch.await()
        error.get()?.let { throw it }
    }
}
