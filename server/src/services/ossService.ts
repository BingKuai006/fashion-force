import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { config } from '../config/index.js';

interface UploadPolicy {
  policy: string;
  signature: string;
  upload_dir: string;
  upload_host: string;
  expire_in_seconds: number;
  max_file_size_mb: number;
  capacity_limit_mb: number;
  oss_access_key_id: string;
  x_oss_object_acl: string;
  x_oss_forbid_overwrite: string;
}

interface OssUploadResult {
  ossUrl: string;  // oss://dashscope-instant/...
}

// 获取文件上传凭证
async function getUploadPolicy(modelName: string): Promise<UploadPolicy> {
  const url = 'https://dashscope.aliyuncs.com/api/v1/uploads';
  const headers = {
    'Authorization': `Bearer ${config.dashscopeApiKey}`,
    'Content-Type': 'application/json'
  };

  const response = await axios.get(url, {
    headers,
    params: { action: 'getPolicy', model: modelName },
    timeout: 10000
  });

  if (response.status !== 200) {
    throw { code: 'API_ERROR', message: `获取上传凭证失败: ${response.data?.message || response.statusText}` };
  }

  return response.data.data;
}

// 上传文件到 OSS
async function uploadToOss(policy: UploadPolicy, filePath: string): Promise<string> {
  const fileName = path.basename(filePath);
  const key = `${policy.upload_dir}/${fileName}`;

  const formData = new FormData();
  formData.append('OSSAccessKeyId', policy.oss_access_key_id);
  formData.append('Signature', policy.signature);
  formData.append('policy', policy.policy);
  formData.append('x-oss-object-acl', policy.x_oss_object_acl);
  formData.append('x-oss-forbid-overwrite', policy.x_oss_forbid_overwrite);
  formData.append('key', key);
  formData.append('success_action_status', '200');

  // 读取文件并添加到 formData
  const fileBuffer = fs.readFileSync(filePath);
  const file = new Blob([fileBuffer]);
  formData.append('file', file, fileName);

  const response = await axios.post(policy.upload_host, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000
  });

  if (response.status !== 200) {
    throw { code: 'API_ERROR', message: `文件上传失败: ${response.statusText}` };
  }

  // 返回 oss:// URL
  return `oss://${key}`;
}

// 上传本地文件并获取临时 URL（用于百炼模型调用）
export async function uploadFileAndGetUrl(filePath: string, modelName: string): Promise<OssUploadResult> {
  console.log(`[OssService] Starting upload for model: ${modelName}, file: ${filePath}`);

  try {
    // 步骤1: 获取上传凭证
    console.log('[OssService] Step 1: Getting upload policy...');
    const policy = await getUploadPolicy(modelName);
    console.log('[OssService] Got policy, upload_host:', policy.upload_host);

    // 步骤2: 上传文件到 OSS
    console.log('[OssService] Step 2: Uploading file to OSS...');
    const ossUrl = await uploadToOss(policy, filePath);
    console.log('[OssService] Upload successful, ossUrl:', ossUrl);

    return { ossUrl };
  } catch (error: any) {
    console.error('[OssService] Error:', error.message || JSON.stringify(error));

    if (error.response?.status === 429) {
      throw { code: 'API_RATE_LIMIT', message: '文件上传限流，请稍后再试' };
    }

    throw { code: 'UPLOAD_ERROR', message: error.message || '文件上传失败' };
  }
}

export const ossService = { uploadFileAndGetUrl };