<script setup lang="ts">
/* ปักตะกร้า: the products the author recommends, the same list at the end of every journey. */
import { computed } from "vue";
import type { MediaAsset, ShopSettings } from "@/types/content";
import { SHOP_DEFAULTS, safeShopUrl, shopItems } from "@/utils/shop";

const props = defineProps<{ shop: ShopSettings; url: (a: MediaAsset, edge?: number) => string }>();
const items = computed(() => shopItems(props.shop));
</script>

<template>
  <section v-if="items.length" id="shop" class="shop" data-mood="notes" aria-labelledby="shop-t">
    <div class="flow">
      <header class="shop-head">
        <p class="shop-kicker">Shop the trip</p>
        <h2 id="shop-t" class="shop-title">{{ shop.title?.trim() || SHOP_DEFAULTS.title }}</h2>
        <p v-if="shop.intro?.trim()" class="shop-intro">{{ shop.intro }}</p>
      </header>
      <ul class="shop-list">
        <li v-for="(it, i) in items" :key="i" class="shop-item">
          <a :href="safeShopUrl(it.url)" target="_blank" rel="sponsored nofollow noopener noreferrer" class="shop-link" :title="it.name">
            <span class="shop-ph">
              <img v-if="it.image" :src="url(it.image, 500)" :alt="it.image.alt || it.name" loading="lazy" decoding="async" :style="it.image.focus ? { objectPosition: it.image.focus } : undefined">
              <span v-else class="shop-ph-empty" aria-hidden="true">🛒</span>
            </span>
            <span class="shop-body">
              <span class="shop-name">{{ it.name }}</span>
              <span v-if="it.note?.trim()" class="shop-note">{{ it.note }}</span>
              <span class="shop-foot">
                <span v-if="it.price?.trim()" class="shop-price">{{ it.price }}</span>
                <span class="shop-go">ดูใน Shopee <span aria-hidden="true">↗</span></span>
              </span>
            </span>
          </a>
        </li>
      </ul>
      <p class="shop-disclosure">{{ shop.disclosure?.trim() || SHOP_DEFAULTS.disclosure }}</p>
    </div>
  </section>
</template>
