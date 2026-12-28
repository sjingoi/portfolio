---
title: FINCH Satellite Firmware
description: Embedded real-time flight software for a 3U CubeSat, written in C on Zephyr RTOS. UofT Aerospace Team.
github: https://github.com/utat-ss/finch-firmware
tags: [C, Zephyr RTOS, STM32, CAN, CSP, MCUboot]
order: 2
date: May 2026 — Present
thumbnail: /projects/utat.png
---

I'm the deputy firmware lead on FINCH, a 3U CubeSat being built by the University of Toronto Aerospace Team. The flight software is written in C on Zephyr RTOS and targets STM32G4 and STM32H7 microcontrollers. Alongside my own development work, I review embedded C, onboard new members, and advise the team on concurrency and fault tolerance.

## Networking

The satellite communicates using the [CubeSat Space Protocol](https://github.com/libcsp/libcsp) (CSP), a small network stack that lets the same application code run over different physical links.

- Extended the team's CSP layer with a CAN interface ([#181](https://github.com/utat-ss/finch-firmware/pull/181)), and brought up CSP over UART on the payload development board.
- Designed a CSP service that exposes attitude control (ADCS) commands over the network ([#182](https://github.com/utat-ss/finch-firmware/pull/182)). It validates each request and returns either data or an error code.
- Wrote on-target tests covering valid commands, unknown commands, and malformed packets.
- Wrote a Python tool to talk to the onboard computer from a host machine over CAN.

A teammate has since built firmware updates over CAN on top of this work ([#186](https://github.com/utat-ss/finch-firmware/pull/186)).

## Camera

I'm developing the image pipeline for the payload board ([#188](https://github.com/utat-ss/finch-firmware/pull/188/)). An OV7670 sensor is configured over I2C and clocked by a PWM timer on the STM32H7. Frames are captured through DCMI and DMA at 320×240, then split into packets and sent to a host computer over CSP.

<div class="img-row">
  <img src="/projects/finch-camera.jpg" alt="OV7670 camera module wired to an STM32H7 Nucleo development board" width="1600" height="1200" style="flex: 1.333">
  <img src="/projects/finch-camera-frame.png" alt="A 320×240 frame captured by the camera, viewed in YUView" width="1965" height="1230" style="flex: 1.598">
</div>

## Bootloader

As an onboarding project, I implemented a dual-slot MCUboot bootloader on an STM32G4 board, with a custom flash layout for the swap-using-offset algorithm and updates triggered from application code.
