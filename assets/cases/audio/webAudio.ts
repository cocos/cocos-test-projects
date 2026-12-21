import { _decorator, assetManager, AudioClip, AudioSource, Button, Color, Component, Graphics, instantiate, isValid, Label, Node, Prefab, UITransform } from 'cc';
import { HTML5, SUDV2, WECHAT } from 'cc/env';

const { ccclass, property } = _decorator;
const { AudioType } = AudioClip;
const { AudioState } = AudioSource;
type Panel = { node: Node, mode: Label };
type LoadMode = AudioClip['loadMode'];

@ccclass('WebAudioTest')
export class WebAudioTest extends Component {
    @property(AudioClip)
    sample: AudioClip = null!;

    @property(Prefab)
    notSupportTip: Prefab = null!;

    // AAC-LC in ADTS, https://samplefiles.com/audio/aac/
    @property({ tooltip: '可替换为小游戏下载合法域名下的 HTTPS AAC 地址' })
    remoteAacUrl = 'https://samplefiles-cdn.com/audio/aac/sample-10s.aac';

    private _loadedClips: AudioClip[] = [];

    start () {
        const isSupportedMiniGame = WECHAT || SUDV2;
        if (!HTML5 && !isSupportedMiniGame) {
            this.node.addChild(instantiate(this.notSupportTip));
            return;
        }

        const platform = WECHAT ? '微信小游戏' : SUDV2 ? 'OpenPaaS' : 'HTML5 浏览器';
        let comparisonMode: LoadMode | null = null;
        let hint: string;
        if (isSupportedMiniGame) {
            comparisonMode = AudioType.WEB_AUDIO;
            hint = '默认使用 InnerAudio，可指定 WebAudio';
        } else if (this.sample.loadMode === AudioType.WEB_AUDIO) {
            comparisonMode = AudioType.DOM_AUDIO;
            hint = '默认使用 WebAudio，可指定 DOM Audio';
        } else {
            hint = '浏览器未启用 WebAudio，仅测试默认播放';
        }

        this.label(this.node, 'WebAudio 播放测试', 272, 32);
        this.label(this.node, `${platform}  ·  ${hint}`, 231, 19, '#bed0e3');

        const local = new Node('Local MP3');
        const remote = new Node('Remote AAC');
        for (const page of [local, remote]) {
            page.layer = this.node.layer;
            this.node.addChild(page);
            page.active = false;
        }
        const localTab = this.button(this.node, '本地 MP3', -102, 181, 192, () => select(local));
        const remoteTab = this.button(this.node, '远程 AAC', 102, 181, 192, () => select(remote));
        const select = (page: Node) => {
            if (page.active) return;
            const other = page === local ? remote : local;
            other.getComponentsInChildren(AudioSource).forEach(source => source.stop());
            other.active = false;
            page.active = true;
            localTab.color = new Color(local.active ? '#70e2bd' : '#bed0e3');
            remoteTab.color = new Color(remote.active ? '#70e2bd' : '#bed0e3');
            localTab.isUnderline = local.active;
            remoteTab.isUnderline = remote.active;
            if (!page.children.length) {
                this.createPlayers(page, page === remote, comparisonMode);
            }
        };
        select(local);
    }

    onDestroy () {
        // The MP3 referenced by the scene is owned by the asset manager.
        this._loadedClips.forEach(clip => clip.destroy());
    }

    private async createPlayers (page: Node, remote: boolean, comparisonMode: LoadMode | null) {
        this.label(page, remote ? `远程 AAC  ·  ${this.remoteAacUrl.split('/')[2]}` : '播放可循环试听，连点单次音效可测试叠加',
            -189, 19, '#bed0e3');
        const normal = this.panel(page, comparisonMode === null ? 0 : -198, '默认加载', '#85c6ff');
        const comparison = comparisonMode === null ? null
            : this.panel(page, 198, `指定 ${AudioType[comparisonMode]}`, '#70e2bd');

        // Concurrent requests for one URL are merged, even with reloadAsset.
        if (remote) {
            if (comparison) comparison.mode.string = '等待默认加载';
            await this.loadPlayer(normal, this.remoteAacUrl);
        } else {
            this.bindPlayer(normal, this.sample);
        }
        if (comparison && comparisonMode !== null && isValid(this, true)) {
            await this.loadPlayer(comparison, remote ? this.remoteAacUrl : this.sample.nativeUrl, comparisonMode);
        }
    }

    private async loadPlayer (panel: Panel, url: string, mode?: LoadMode) {
        panel.mode.string = '加载中…';
        const remote = url === this.remoteAacUrl;
        const clip = await new Promise<AudioClip | null>(resolve => {
            assetManager.loadRemote<AudioClip>(url, {
                ext: remote ? '.aac' : '.mp3',
                audioLoadMode: mode,
                reloadAsset: true,
                cacheAsset: false,
            }, (err, result) => {
                if (err) console.error('[WebAudioTest]', url, mode, err);
                resolve(err ? null : result);
            });
        });
        if (!isValid(this, true)) {
            clip?.destroy();
            return;
        }
        if (!clip) {
            panel.mode.string = '加载失败';
            panel.mode.color = new Color('#ffb87a');
            return;
        }
        this._loadedClips.push(clip);
        this.bindPlayer(panel, clip, remote);
        if (mode !== undefined && clip.loadMode !== mode) {
            panel.mode.string += '（已回退）';
            panel.mode.color = new Color('#ffb87a');
        }
    }

    private bindPlayer (panel: Panel, clip: AudioClip, remote = false) {
        const { node, mode } = panel;
        const names = {
            [AudioType.MINIGAME_AUDIO]: 'InnerAudio',
            [AudioType.WEB_AUDIO]: 'WebAudio',
            [AudioType.DOM_AUDIO]: 'DOM Audio',
            [AudioType.NATIVE_AUDIO]: 'Native Audio',
            [AudioType.UNKNOWN_AUDIO]: '未知模式',
        };
        mode.string = names[clip.loadMode];
        // nativeUrl is the request URL. The audio metadata holds the path passed to the player.
        const playerUrl = clip._nativeAsset?.url;
        console.log('[WebAudioTest]', node.name, AudioType[clip.loadMode], clip.nativeUrl, playerUrl);

        const source = node.addComponent(AudioSource);
        source.playOnAwake = false;
        source.loop = true;
        source.clip = clip;

        const status = this.label(node, '', 24, 18, '#bed0e3');
        const play = this.button(node, '播放', -83, -39, 154, () => {
            if (source.playing) {
                source.pause();
            } else {
                source.play();
            }
        });
        this.button(node, '停止', 83, -39, 154, () => source.stop());
        if (remote) {
            const path = !playerUrl ? '未知' : playerUrl === this.remoteAacUrl ? '远程 URL' : '本地文件';
            this.label(node, `播放器输入  ·  ${path}`, -103, 19, '#bed0e3');
        } else {
            let shots = 0;
            const shot = this.button(node, '单次音效  ×  0', 0, -105, 320, () => {
                source.playOneShot(clip);
                shot.string = `单次音效  ×  ${++shots}`;
            });
        }

        source.schedule(() => {
            play.string = source.playing ? '暂停' : source.state === AudioState.PAUSED ? '继续' : '播放';
            status.string = `${AudioState[source.state]}    ${source.currentTime.toFixed(1)} / ${source.duration.toFixed(1)} s`;
        }, 0.1);
    }

    private panel (page: Node, x: number, title: string, accent: string): Panel {
        const node = this.box(page, title, x, -1, 372, 288, '#20344b');
        this.label(node, title, 109, 20, '#bed0e3');
        const mode = this.label(node, '加载中…', 65, 28, accent);
        return { node, mode };
    }

    private button (parent: Node, text: string, x: number, y: number, width: number, click: () => void) {
        const node = this.box(parent, text, x, y, width, 52, '#36536f');
        const button = node.addComponent(Button);
        button.transition = Button.Transition.SCALE;
        button.zoomScale = 0.96;
        node.on(Button.EventType.CLICK, click);
        return this.label(node, text, 0, 21);
    }

    private box (parent: Node, name: string, x: number, y: number, width: number, height: number, color: string) {
        const node = new Node(name);
        node.layer = parent.layer;
        parent.addChild(node);
        node.setPosition(x, y);
        node.addComponent(UITransform).setContentSize(width, height);
        const graphics = node.addComponent(Graphics);
        graphics.fillColor = new Color(color);
        graphics.roundRect(-width / 2, -height / 2, width, height, 10);
        graphics.fill();
        return node;
    }

    private label (parent: Node, text: string, y: number, size: number, color = '#ffffff') {
        const node = new Node('Label');
        node.layer = parent.layer;
        parent.addChild(node);
        node.setPosition(0, y);
        const label = node.addComponent(Label);
        label.fontSize = size;
        label.lineHeight = size + 6;
        label.color = new Color(color);
        label.string = text;
        return label;
    }
}
