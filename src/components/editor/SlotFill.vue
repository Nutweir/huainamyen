<script setup lang="ts">
/*
 * Fill an empty photo slot. "เลือกจากอัลบั้ม" opens the phone's photo album (or the computer's files)
 * straight away and uploads what you pick, with progress; "จากคลัง" picks something already uploaded
 * (and offers crop/rotate before uploading). Emits the assets, clip posters included.
 */
import { computed, ref } from "vue";
import type { MediaAsset } from "@/types/content";
import { useBackend } from "@/services";
import { uploadFiles } from "@/composables/useFileDrop";
import { useToast } from "@/composables/useToast";
import MediaPicker from "@/components/admin/MediaPicker.vue";

const props = withDefaults(defineProps<{ tripId: string; accept?: "image" | "video" | "any"; multiple?: boolean; layout?: string; library?: boolean; compact?: boolean }>(), {
  accept: "image", multiple: false, layout: "", library: true, compact: false,
});
const emit = defineEmits<{ filled: [MediaAsset[]] }>();
const { repo } = useBackend();
const { toast } = useToast();
const input = ref<HTMLInputElement | null>(null);
const picker = ref<InstanceType<typeof MediaPicker> | null>(null);
const progress = ref<{ done: number; total: number } | null>(null);
const acceptAttr = computed(() => ({ image: "image/*,.heic,.dng", video: "video/*,.mov,.mp4", any: "image/*,video/*,.heic,.dng,.mov" })[props.accept]);
const albumLabel = computed(() => (props.accept === "video" ? "เลือกคลิปจากอัลบั้ม" : props.accept === "any" ? "เลือกรูป/คลิปจากอัลบั้ม" : "เลือกรูปจากอัลบั้ม"));

async function chosen(list: FileList | null) {
  const files = Array.from(list || []);
  if (input.value) input.value.value = "";
  if (!files.length) return;
  progress.value = { done: 0, total: files.length };
  const errors: string[] = [];
  const assets = await uploadFiles(files, { tripId: props.tripId }, (done, total, err) => { progress.value = { done, total }; if (err) errors.push(err); });
  progress.value = null;
  if (errors.length) toast(errors.join(" · "), true);
  if (!assets.length) return;
  // clips bring their poster frame along so the story can show it
  if (assets.some(a => a.posterId)) {
    const all = await repo.listMedia({ tripId: props.tripId });
    assets.push(...all.filter(m => assets.some(a => a.posterId === m.id)));
  }
  emit("filled", assets);
  toast(`✓ อัปโหลด ${assets.filter(a => !assets.some(v => v.posterId === a.id)).length} ไฟล์แล้ว — บันทึกเป็นฉบับร่างอัตโนมัติ`);
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5" data-no-drag>
    <button
      type="button" class="btn" :class="compact ? 'min-h-9 px-3 text-sm' : ''" :disabled="!!progress"
      @click.stop="input?.click()"
    >
      <span aria-hidden="true">📷</span> {{ progress ? `กำลังอัปโหลด ${progress.done}/${progress.total}…` : albumLabel }}
    </button>
    <input ref="input" type="file" class="sr-only" tabindex="-1" :accept="acceptAttr" :multiple="multiple" @change="chosen(($event.target as HTMLInputElement).files)">
    <button v-if="library" type="button" class="btn btn-ghost" :class="compact ? 'min-h-9 px-3 text-sm' : ''" :disabled="!!progress" @click.stop="picker?.open()">จากคลัง / ครอปก่อน</button>
    <span v-if="progress" class="sr-only" role="status">กำลังอัปโหลด {{ progress.done }} จาก {{ progress.total }}</span>
    <MediaPicker
      v-if="library" ref="picker" :kind="accept === 'video' ? 'video' : 'image'" :multiple="multiple"
      :trip-id="tripId" :layout="layout" @pick="a => emit('filled', a)"
    />
  </div>
</template>
