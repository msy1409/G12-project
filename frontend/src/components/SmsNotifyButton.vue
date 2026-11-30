<template>
  <el-button :type="btnType" :size="size" :link="link" @click="notify">
    {{ label }}
  </el-button>
</template>

<script setup>
import { ElMessageBox } from 'element-plus'

/**
 * 短信通知访客（占位组件）。
 * 仅提供入口与「暂未实现」提示弹窗，不接短信通道、不发任何请求；
 * 后续接入短信网关时，在 notify() 内替换为真实发送接口即可。
 */
const props = defineProps({
  visitorName: { type: String, default: '' },
  phone: { type: String, default: '' },
  label: { type: String, default: '短信通知访客' },
  link: { type: Boolean, default: false },
  size: { type: String, default: 'default' },
  btnType: { type: String, default: 'primary' }
})

function notify() {
  const receiver = [props.visitorName, props.phone].filter(Boolean).join(' · ') || '未填写'
  ElMessageBox.alert(
    `短信通道暂未接入，该功能暂未实现；当前需由被访员工线下将核验码转达访客（收件人：${receiver}）。`,
    '短信通知访客',
    { confirmButtonText: '知道了', type: 'info' }
  )
}
</script>
