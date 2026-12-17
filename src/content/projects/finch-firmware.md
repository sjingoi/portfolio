---
title: FINCH Satellite Firmware
description: Embedded real-time flight software for a 3U CubeSat, written in C on Zephyr RTOS. UofT Aerospace Team.
github: https://github.com/utat-ss/finch-firmware
tags: [C, Zephyr RTOS, STM32, CAN, CSP]
order: 2
date: May 2026 — Present
thumbnail: /projects/utat.png
---

I'm the deputy firmware lead on FINCH, a 3U CubeSat being built by the University of Toronto Aerospace Team. The flight software runs on Zephyr RTOS on STM32G4 microcontrollers.

- Built a concurrent, link-agnostic [CubeSat Space Protocol](https://github.com/libcsp/libcsp) layer over UART and CAN, connecting 3 onboard computers and decoupling flight software from the physical bus.
- Replaced a raw CAN command between the OBC and ADCS with a CSP service ([#182](https://github.com/utat-ss/finch-firmware/pull/182)), and added an optional CAN interface for CSP init ([#181](https://github.com/utat-ss/finch-firmware/pull/181)).
- Wrote a Python tool to exercise CSP from a host machine (ping, ADCS requests), plus loopback tests for the CSP stack.
- Review embedded C changes and advise the team on concurrency and fault tolerance.

```
$ python3 ./tool/csptool.py
  1) ping
  2) adcs get id
  q) exit
> 1
Pinging node 1 with 100 bytes...
Reply from node 1: bytes=100 time=39.0 ms
```
