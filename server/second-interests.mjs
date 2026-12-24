// Saved-trip ranking only. Each entry has a verbatim source in docs/second-interests.md.
export const secondInterest={
  '798':'History',
  'shichahai':'Nature',
  'temple-heaven':'Nature',
  'cd-resort':'Nature',
  'dufu':'Nature',
  'guangdong-museum':'Nature',
  'yuexiu':'History',
  'bai':'Nature',
  'hefang':'History',
  'longjing':'Food',
  'victoria-peak':'Modern city',
  'jd-taoyangli':'History',
  'km-old-street':'History',
  'mo-senado':'Food',
  'xuanwu-lake':'History',
  'qd-badaguan':'Nature',
  'qd-beer':'History',
  'nanjing-road':'History',
  'bund':'History',
  'west-bund':'History',
  'yuyuan':'Nature',
  'sys-beiling':'History',
  'lianhuashan':'Modern city',
  'jinji':'Nature',
  'huaqing':'Nature',
  'nanputuo':'Nature'
};

export const hasInterest=(place,interest)=>place.interest===interest||secondInterest[place.id]===interest;
