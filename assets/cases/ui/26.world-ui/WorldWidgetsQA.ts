import { _decorator, Button, Component, Label, PageView, ProgressBar, ScrollView, Slider, Toggle } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldWidgetsQA')
export class WorldWidgetsQA extends Component {
    @property([Toggle]) presets: Toggle[] = [];
    @property(Slider) slider: Slider = null!;
    @property(ProgressBar) progress: ProgressBar = null!;
    @property(Label) value: Label = null!;
    @property(Button) reverse: Button = null!;
    @property(ScrollView) strip: ScrollView = null!;
    @property(PageView) pages: PageView = null!;
    @property(Label) status: Label = null!;

    start (): void {
        this.presets.forEach((toggle, i) => {
            toggle.node.on(Toggle.EventType.TOGGLE, () => {
                if (!toggle.isChecked) return;
                this.slider.progress = (i + 1) / 4;
                this.updateProgress();
            });
        });
        this.slider.node.on('slide', this.updateProgress, this);
        this.reverse.node.on(Button.EventType.CLICK, () => {
            this.progress.reverse = !this.progress.reverse;
            this.updateProgress();
        });
        this.strip.node.on('scroll-ended', () => {
            this.status.string = '横向滚动结束  ·  偏移 ' + Math.round(Math.abs(this.strip.getScrollOffset().x));
        });
        this.pages.node.on('page-turning', () => {
            this.status.string = '自由尺寸  ·  第 ' + (this.pages.getCurrentPageIndex() + 1) + ' 页';
        });
        this.updateProgress();
    }

    private updateProgress (): void {
        this.progress.progress = this.slider.progress;
        const preset = Math.round(this.slider.progress * 4) - 1;
        if (this.presets[preset] && Math.abs(this.slider.progress - (preset + 1) / 4) < 0.001) {
            this.presets[preset].setIsCheckedWithoutNotify(true);
        }
        this.value.string = Math.round(this.progress.progress * 100) + '%';
        this.status.string = this.progress.reverse ? '进度条  ·  从右向左' : '进度条  ·  从左向右';
    }
}
