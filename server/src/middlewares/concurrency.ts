// 并发控制：服务全局最多5个请求，单用户单功能最多1个pending请求

interface RequestInfo {
  userId: string;
  function: string;
  timestamp: number;
}

// 服务全局请求池
const globalRequests: RequestInfo[] = [];
const MAX_GLOBAL_REQUESTS = 5;

// 单用户单功能请求池
const userFunctionRequests = new Map<string, RequestInfo>();

function getUserId(req: any): string {
  // 简化：使用 IP 地址作为用户标识
  return req.ip || req.connection?.remoteAddress || 'anonymous';
}

function getUserFunctionKey(userId: string, functionName: string): string {
  return `${userId}:${functionName}`;
}

export function checkConcurrency(req: any, functionName: string): { allowed: boolean; message?: string } {
  const userId = getUserId(req);
  const userFunctionKey = getUserFunctionKey(userId, functionName);
  
  // 检查单用户单功能限制
  if (userFunctionRequests.has(userFunctionKey)) {
    const existing = userFunctionRequests.get(userFunctionKey)!;
    const age = Date.now() - existing.timestamp;
    // 10分钟超时清理
    if (age < 10 * 60 * 1000) {
      return {
        allowed: false,
        message: '您当前有正在处理的任务，请稍后再试'
      };
    }
    // 超时则清理
    userFunctionRequests.delete(userFunctionKey);
  }
  
  // 检查全局限制
  if (globalRequests.length >= MAX_GLOBAL_REQUESTS) {
    return {
      allowed: false,
      message: '服务繁忙，请稍后再试'
    };
  }
  
  return { allowed: true };
}

export function acquireSlot(req: any, functionName: string): boolean {
  const result = checkConcurrency(req, functionName);
  if (!result.allowed) {
    return false;
  }
  
  const userId = getUserId(req);
  const userFunctionKey = getUserFunctionKey(userId, functionName);
  
  // 登记请求
  const requestInfo: RequestInfo = {
    userId,
    function: functionName,
    timestamp: Date.now()
  };
  
  globalRequests.push(requestInfo);
  userFunctionRequests.set(userFunctionKey, requestInfo);
  
  return true;
}

export function releaseSlot(req: any, functionName: string): void {
  const userId = getUserId(req);
  const userFunctionKey = getUserFunctionKey(userId, functionName);
  
  // 从全局池移除
  const idx = globalRequests.findIndex(r => r.userId === userId && r.function === functionName);
  if (idx !== -1) {
    globalRequests.splice(idx, 1);
  }
  
  // 从用户功能池移除
  userFunctionRequests.delete(userFunctionKey);
}

// 定时清理过期请求（每分钟）
setInterval(() => {
  const now = Date.now();
  const timeout = 10 * 60 * 1000; // 10分钟
  
  // 清理全局池
  for (let i = globalRequests.length - 1; i >= 0; i--) {
    if (now - globalRequests[i].timestamp > timeout) {
      globalRequests.splice(i, 1);
    }
  }
  
  // 清理用户功能池
  for (const [key, info] of userFunctionRequests.entries()) {
    if (now - info.timestamp > timeout) {
      userFunctionRequests.delete(key);
    }
  }
}, 60000);

export const concurrency = {
  check: checkConcurrency,
  acquire: acquireSlot,
  release: releaseSlot
};