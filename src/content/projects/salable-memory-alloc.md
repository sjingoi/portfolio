---
title: Scalable Memory Allocator
description: C implementation of the Hoard Memory Allocator, which scales over mutliples threads. CSC469 Assignment 2
tags: [C, Concurrency, Cache Optimization]
order: 2
date: March 2026
thumbnail: https://images.jingoi.com/scalable-memory-allocator/cache-scratch.png
---

Implemented a multithreaded malloc/free implementation based on the Hoard allocator, using per-thread heaps and cache-line-aligned superblocks to reduce lock contention and prevent false sharing. Achieved near-constant runtime as thread count increased, versus linear slowdown with a single-lock allocator.

## Design

The allocator we designed is a Hoard-style allocator. We used superblocks that are allocated across several per-CPU heaps, with one global heap that is accessed less frequently. There are separate heaps for each size class, with size classes as powers of two starting from 16 bytes. Each heap is a doubly linked list of superblocks.

On each `malloc`, the size class of the request is determined and, based on the CPU the thread is running on, a lock is acquired for the heap assigned to that core and a superblock with space is located. If there are no superblocks with enough space, the allocator gets superblocks from the global heap, for which a global heap lock is used.

If a request is larger than half a page (one superblock is always one page), we use a simple allocator that requests enough pages to fit the request.

## Alternatives

The first alternative we considered was an implementation with a single global heap with a single lock around every access. This would have been much faster for single-threaded applications, but performance degrades significantly once multiple threads are used. We converted this allocator into a Hoard allocator to solve the scalability issues.

## Results

Benchmarks compare our allocator (`a2alloc`) against `libc` and `kheap` (a single-lock allocator).

### cache-scratch

![cache-scratch (runtime, seconds) vs. number of threads for libc, kheap and a2alloc](https://images.jingoi.com/scalable-memory-allocator/cache-scratch.png)

### cache-thrash

![cache-thrash (runtime, seconds) vs. number of threads for libc, kheap and a2alloc](https://images.jingoi.com/scalable-memory-allocator/cache-thrash.png)

### Larson

![Larson (throughput, memory ops per second) vs. number of threads for libc, kheap and a2alloc](https://images.jingoi.com/scalable-memory-allocator/larson.png)

### linux-scalability

![linux-scalability (runtime, seconds) vs. number of threads for libc, kheap and a2alloc](https://images.jingoi.com/scalable-memory-allocator/linux-scalability.png)

### Phong

![Phong (runtime, seconds) vs. number of threads for libc, kheap and a2alloc](https://images.jingoi.com/scalable-memory-allocator/phong.png)

### threadtest

![threadtest (runtime, seconds) vs. number of threads for libc, kheap and a2alloc](https://images.jingoi.com/scalable-memory-allocator/threadtest.png)

### Memory usage

Average memory usage in bytes, 6 threads, 3 runs:

| Benchmark | a2alloc | kheap | libc |
|---|---:|---:|---:|
| cache-scratch | 36,863 | 16,383 | 135,168 |
| cache-thrash | 28,671 | 12,287 | 135,168 |
| larson | 4,046,847 | 2,109,439 | 2,433,024 |
| linux-scalability | 77,475,839 | 49,569,791 | N/A |
| phong | 4,100,095 | 3,690,495 | N/A |
| threadtest | 57,343 | 20,479 | 135,168 |

![Memory usage normalized to the highest allocator per benchmark](https://images.jingoi.com/scalable-memory-allocator/memory-usage.png)

## Discussion

cache-scratch, cache-thrash, and Phong show very good results for our allocator, which indicates that false sharing and passive false sharing are mostly avoided.

While performance was generally good, there are still some scalability problems. On the Larson benchmark, libc's throughput increases as threads are added: about 60 million operations per second on one core, reaching 240 million on 6 threads. We did not see this with our allocator or with kheap. Ours stayed between 30 and 40 million operations per second at every thread count, and kheap between 10 and 25 million. So libc scales linearly with threads, as expected, while our allocator does not.
