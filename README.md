# test-cases-3d

## WebAudio 播放测试

从测试列表进入 `audio → webAudio`，或直接打开 [webAudio.scene](assets/cases/audio/webAudio.scene)。下图截自 Web 桌面版，左右两栏播放同一段音频，便于比较加载模式。

| 本地 MP3 | 远程 AAC |
| :---: | :---: |
| [![本地 MP3 播放与单次音效测试](docs/screenshots/web-audio-local.png)](docs/screenshots/web-audio-local.png) | [![远程 AAC 播放与播放器输入路径](docs/screenshots/web-audio-remote.png)](docs/screenshots/web-audio-remote.png) |

- **Web** 默认使用 WebAudio，右侧指定 DOM Audio。浏览器未启用 WebAudio 时只显示默认播放器。
- **微信小游戏和 OpenPaaS（SUDV2）** 默认使用 InnerAudio，右侧指定 WebAudio。若实际模式与指定模式不同，面板会标记“已回退”。
- **其他平台** 显示“平台不支持该测试例”蒙版并拦截操作。

在“本地 MP3”中可以播放、暂停、停止，或连点“单次音效”测试叠加播放。切到“远程 AAC”可查看播放器收到的是远程 URL 还是本地文件。小游戏测试前请确认下载域名已获允许，也可以在场景组件的 `remoteAacUrl` 中填写可访问的 HTTPS AAC 地址。
