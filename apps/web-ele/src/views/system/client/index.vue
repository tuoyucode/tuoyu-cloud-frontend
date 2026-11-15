<script lang="ts" setup>
import type { ClientApi } from '@tuoyu/shared/api/system/client';

import type { VxeTableGridOptions } from '#/adapter/vxe-table';

import { ref } from 'vue';

import { Page, useVbenDrawer } from '@vben/common-ui';
import { formatDate } from '@vben/utils';

import {
  exportClient,
  listClient,
  removeClient,
  updateClientStatus,
} from '@tuoyu/shared/api/system/client';
import { DictType } from '@tuoyu/shared/api/system/dict';
import { toPageQuery } from '@tuoyu/shared/utils/page-query';
import {
  hasPermission,
  hasSuperAdminPermission,
} from '@tuoyu/shared/utils/permission';
import {
  ElButton,
  ElMessage,
  ElMessageBox,
  ElPopconfirm,
  ElSwitch,
} from 'element-plus';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import DictTag from '#/components/dict-tag.vue';
import { $t } from '#/locales';

import ClientDrawer from './client-drawer.vue';
import { useColumns, useSearchSchema } from './data';

defineOptions({ name: 'SystemClient' });

/** 字典 sys_normal_disable：0 正常，1 停用 */
const STATUS_NORMAL = '0';
const STATUS_DISABLED = '1';

const [Drawer, drawerApi] = useVbenDrawer({
  connectedComponent: ClientDrawer,
  destroyOnClose: true,
});

/** 已勾选的行数，用于启用“删除所选” */
const selectedCount = ref(0);

/** 正在切换状态的行，避免重复点击 */
const switching = ref(new Set<string>());

const [Grid, gridApi] = useVbenVxeGrid({
  formOptions: {
    schema: useSearchSchema(),
    submitOnChange: false,
    wrapperClass: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4',
  },
  gridEvents: {
    checkboxAll: updateSelectedCount,
    checkboxChange: updateSelectedCount,
  },
  gridOptions: {
    checkboxConfig: { highlight: true },
    columns: useColumns(),
    height: 'auto',
    keepSource: true,
    pagerConfig: { pageSize: 10, pageSizes: [10, 20, 50, 100] },
    proxyConfig: {
      ajax: {
        query: async ({ page }, formValues) => {
          selectedCount.value = 0;
          return await listClient({
            ...toPageQuery(page),
            ...formValues,
          });
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  } as VxeTableGridOptions<ClientApi.Client>,
});

function updateSelectedCount() {
  selectedCount.value = gridApi.grid.getCheckboxRecords().length;
}

function reload() {
  gridApi.query();
}

function onCreate() {
  drawerApi.setData({}).open();
}

function onEdit(row: ClientApi.Client) {
  drawerApi.setData({ id: row.id }).open();
}

async function onDelete(row: ClientApi.Client) {
  await removeClient([row.id]);
  ElMessage.success($t('crud.deleted'));
  reload();
}

async function onBatchDelete() {
  const rows = gridApi.grid.getCheckboxRecords() as ClientApi.Client[];
  if (rows.length === 0) {
    return;
  }
  try {
    await ElMessageBox.confirm(
      $t('system.client.confirmBatchDelete', { count: rows.length }),
      $t('crud.batchDelete'),
      {
        cancelButtonText: $t('common.cancel'),
        confirmButtonClass: 'el-button--danger',
        confirmButtonText: $t('crud.batchDelete'),
        type: 'warning',
      },
    );
  } catch {
    // 取消
    return;
  }
  await removeClient(rows.map((row) => row.id));
  ElMessage.success($t('crud.deleted'));
  reload();
}

async function onStatusChange(row: ClientApi.Client, checked: boolean) {
  const status = checked ? STATUS_NORMAL : STATUS_DISABLED;
  switching.value.add(row.id);
  try {
    await updateClientStatus(row.clientId, status);
    row.status = status;
    ElMessage.success(
      $t(checked ? 'crud.enabledName' : 'crud.disabledName', {
        name: row.clientKey,
      }),
    );
  } finally {
    switching.value.delete(row.id);
  }
}

async function onExport() {
  const query = await gridApi.formApi.getValues();
  const fileName = `${$t('system.client.exportFileName')}_${formatDate(new Date(), 'YYYYMMDD_HHmmss')}.xlsx`;
  await exportClient(query, fileName);
}
</script>

<template>
  <Page auto-content-height>
    <Drawer @success="reload" />
    <Grid :table-title="$t('system.client.list')">
      <template #toolbar-actions>
        <div class="flex gap-2">
          <ElButton
            v-if="hasSuperAdminPermission('system:client:add')"
            type="primary"
            @click="onCreate"
          >
            {{ $t('system.client.create') }}
          </ElButton>
          <ElButton
            v-if="hasSuperAdminPermission('system:client:remove')"
            :disabled="selectedCount === 0"
            plain
            type="danger"
            @click="onBatchDelete"
          >
            {{ $t('crud.batchDelete') }}
          </ElButton>
          <ElButton
            v-if="hasPermission('system:client:export')"
            @click="onExport"
          >
            {{ $t('crud.export') }}
          </ElButton>
        </div>
      </template>

      <template #grantTypes="{ row }">
        <div class="flex flex-wrap gap-1">
          <DictTag
            v-for="grantType in row.grantTypeList ?? []"
            :key="grantType"
            :dict-type="DictType.GRANT_TYPE"
            :value="grantType"
          />
        </div>
      </template>

      <template #status="{ row }">
        <ElSwitch
          :disabled="!hasSuperAdminPermission('system:client:edit')"
          :loading="switching.has(row.id)"
          :model-value="row.status === STATUS_NORMAL"
          @change="(checked) => onStatusChange(row, checked as boolean)"
        />
      </template>

      <template #actions="{ row }">
        <ElButton
          v-if="hasSuperAdminPermission('system:client:edit')"
          link
          size="small"
          type="primary"
          @click="onEdit(row)"
        >
          {{ $t('common.edit') }}
        </ElButton>
        <ElPopconfirm
          v-if="hasSuperAdminPermission('system:client:remove')"
          :cancel-button-text="$t('common.cancel')"
          :confirm-button-text="$t('system.client.delete')"
          :title="$t('system.client.confirmDelete', { name: row.clientKey })"
          confirm-button-type="danger"
          placement="left"
          width="240"
          @confirm="onDelete(row)"
        >
          <template #reference>
            <ElButton link size="small" type="danger">
              {{ $t('common.delete') }}
            </ElButton>
          </template>
        </ElPopconfirm>
      </template>
    </Grid>
  </Page>
</template>
