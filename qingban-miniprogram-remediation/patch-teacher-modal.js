const fs=require('node:fs');
const base='miniprogram/pages/admin/teachers/';
let js=fs.readFileSync(base+'index.js','utf8');
js=js.replace("    selected: null,\n", "    selected: null,\n    detailModalVisible: false,\n");
js=js.replace("      selected: t,\n", "      selected: t,\n      detailModalVisible: true,\n");
js=js.replace("  onInput(e) {\n", "  onCloseDetails() { this.setData({ detailModalVisible: false }); },\n  noop() {},\n  onInput(e) {\n");
fs.writeFileSync(base+'index.js',js);
let w=fs.readFileSync(base+'index.wxml','utf8');
const start=w.indexOf('  <view class="card card-mint" wx:if="{{selected}}">');
const end=w.indexOf('\n\n  <view class="bottom-nav">',start);
if(start<0||end<0) throw Error('teacher detail block not found');
const modal=`  <view class="modal-mask teacher-detail-mask" wx:if="{{detailModalVisible && selected}}" catchtap="onCloseDetails">
    <view class="modal-sheet teacher-detail-sheet" catchtap="noop">
      <view class="detail-header"><view><view class="section-title">教师详情</view><view class="section-sub">{{selected.name}} · {{selected.schoolTag}}</view></view><text class="detail-close" bindtap="onCloseDetails">关闭</text></view>
      <scroll-view class="teacher-detail-scroll" scroll-y="true">
        <view class="detail-section"><view class="section-title">内部评估</view><text class="field-label">内部评级（A/B/C/D）</text><input class="input" data-field="gradeInput" value="{{gradeInput}}" bindinput="onInput"/><text class="field-label">内部评分（0-100）</text><input class="input" type="number" data-field="scoreInput" value="{{scoreInput}}" bindinput="onInput"/><text class="field-label">内部试讲评语</text><textarea class="textarea" data-field="evalNoteInput" value="{{evalNoteInput}}" bindinput="onInput"/></view>
        <view class="detail-section gift-quota-card"><view class="detail-section-heading"><view><view class="section-title">赠课额度管理</view><view class="section-sub">当前可发放余额</view></view><view class="gift-balance">{{selected.teacherGiftQuota || 0}} <text>节</text></view></view><text class="field-label">本次发放数量</text><input class="input" type="number" data-field="giftQuotaInput" value="{{giftQuotaInput}}" bindinput="onInput" placeholder="请输入 1–200 节"/><button class="btn btn-primary btn-sm gift-grant-button" bindtap="onGrantTeacherGift">确认发放赠课额度</button><view class="gift-history" wx:if="{{selected.teacherGiftHistory && selected.teacherGiftHistory.length}}"><view class="field-label">最近发放记录</view><view class="gift-history-row" wx:for="{{selected.teacherGiftHistory}}" wx:key="at"><text>{{item.at}}</text><text class="gift-history-delta">{{item.action === 'grant' ? '+' : '-'}}{{item.delta || 1}} 节</text></view></view></view>
        <view class="detail-section"><view class="section-title">审核状态</view><view class="btn-row"><button class="btn btn-primary btn-sm" data-status="approved" bindtap="onAudit">审核通过</button><button class="btn btn-outline btn-sm" data-status="rejected" bindtap="onAudit">暂不通过</button></view></view>
        <view class="detail-section"><view class="section-title">违约与放鸽子处置 <text class="section-sub">（仅后台可见）</text></view><input class="input" data-field="vioMemo" value="{{vioMemo}}" bindinput="onInput" placeholder="违约说明/备注"/><view class="btn-row"><button class="btn btn-danger btn-sm" data-type="trial_no_show" bindtap="onViolation">记试课放鸽子</button><button class="btn btn-danger btn-sm" data-type="formal_no_show" bindtap="onViolation">记正课放鸽子</button></view><view class="section-sub" wx:if="{{selected.internal && (selected.internal.internalMemo || selected.internal.settlementMemo)}}">内部异常备注：{{selected.internal.internalMemo || selected.internal.settlementMemo}}</view></view>
      </scroll-view>
    </view>
  </view>`;
w=w.slice(0,start)+modal+w.slice(end);
fs.writeFileSync(base+'index.wxml',w);
