Pod::Spec.new do |s|
  s.name = 'AtlasStoreReview'
  s.version = '1.0.0'
  s.summary = 'China Atlas in-app review request.'
  s.homepage = 'https://liuzhanrui30-boop.github.io/china-atlas'
  s.author = 'China Atlas'
  s.license = { :type => 'Proprietary' }
  s.source = { :path => '.' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.frameworks = 'Network', 'StoreKit', 'UIKit'
end
