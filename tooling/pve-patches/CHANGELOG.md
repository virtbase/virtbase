# Changelog

## [1.1.1](https://github.com/virtbase/virtbase/compare/pve-patches-v1.1.0...pve-patches-v1.1.1) (2026-12-18)


### Bug Fixes

* **pve-patches:** rebase the hookscript patch onto qemu-server 9.2.26 ([#144](https://github.com/virtbase/virtbase/issues/144)) ([66b8b92](https://github.com/virtbase/virtbase/commit/66b8b92bcce116e7d3596d5c956438058d7b1006))
* **pve-patches:** rebase the patches onto the current Proxmox VE packages ([#108](https://github.com/virtbase/virtbase/issues/108)) ([270024b](https://github.com/virtbase/virtbase/commit/270024bd4a6812e35759daebf5a8b1dc3536cc56))
* **pve-patches:** rebase the patches onto the current Proxmox VE packages ([#118](https://github.com/virtbase/virtbase/issues/118)) ([1d7ac9c](https://github.com/virtbase/virtbase/commit/1d7ac9c93fa52d811d1a68e95b6665c87e8b82b4))

## [1.1.0](https://github.com/virtbase/virtbase/compare/pve-patches-v1.0.0...pve-patches-v1.1.0) (2026-11-01)


### Features

* **pve-patches:** release the package and watch upstream Proxmox VE ([#98](https://github.com/virtbase/virtbase/issues/98)) ([#102](https://github.com/virtbase/virtbase/issues/102)) ([c877500](https://github.com/virtbase/virtbase/commit/c8775006f6bbbe1e683d5e04cc2d81d0ade0eb4a))

## 1.0.0 (2026-08-30)

### Features

- Ships the snippet-upload, snippet-mode and hookscript patches for Proxmox VE
  9, with a dpkg file trigger that reapplies them after any package writes to
  `/usr/share/perl5/PVE`, a daily systemd timer, and the patch state as
  node_exporter textfile metrics.
