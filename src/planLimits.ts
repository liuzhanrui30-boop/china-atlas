// Lifetime answered questions. The server enforces both daily safeguards separately.
export const freeQuestions=5;

const messages={
  sign_in_required:['Sign in to ask','请登录后提问'],
  free_limit:['You’ve used all five free questions.','五次免费提问已用完。'],
  fair_use:['You’ve reached today’s question limit. Try again after midnight UTC.','今天的提问已达上限。请在 UTC 零点后重试。'],
  in_progress:['Wait for your other questions to finish, then try again.','请等其他问题回答完毕后重试。'],
  reply_lost:['The answer didn’t reach you. Send it again to ask once more.','回答没有送达。再发一次即可重新提问。'],
  text_limit:['You’ve reached today’s text translation limit. Try again after midnight UTC.','今天的文字翻译次数已用完。请在 UTC 零点后重试。'],
  photo_limit:['You’ve reached today’s photo translation limit. Try again after midnight UTC.','今天的照片翻译次数已用完。请在 UTC 零点后重试。'],
  monthly_limit:['The monthly spending limit has been reached. Try again next month.','本月服务预算已达上限。请下月再试。'],
  service_limit:['The service is busy. The daily service limit resets at midnight UTC.','服务繁忙。每日服务额度将在 UTC 零点重置。'],
  busy:['The service is busy. Try again later.','服务繁忙，请稍后重试。']
} as const;
export function limitResponse(value:unknown,language:string,retry?:'question'|'translation'){
  const code=typeof value==='string'&&Object.hasOwn(messages,value)?value as keyof typeof messages:'busy';
  const zh=language==='zh';
  if(retry&&code==='in_progress')return {code,error:retry==='translation'?
    (zh?'翻译仍在进行中，请过一分钟再试。':'Your translation is still in progress. Try again in a minute.'):
    (zh?'这个问题还在回答中，请过一分钟再试。':'Your question is still being answered. Try again in a minute.')};
  if(retry==='translation'&&code==='reply_lost')
    return {code,error:zh?'翻译结果没有送达，请重试。':'The translation didn’t reach you. Try again.'};
  return {code,error:messages[code][zh?1:0]};
}
