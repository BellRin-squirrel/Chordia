require 'json'

package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'chordia-native-menu'
  s.version        = package['version']
  s.summary        = 'Native iOS UIButton UIMenu for Chordia'
  s.description    = 'Lightweight UIKit UIButton with UIMenu for Chordia Mobile'
  s.license        = 'MIT'
  s.author         = 'Chordia'
  s.homepage       = 'https://github.com/BellRin-squirrel/Chordia'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.4'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = 'ios/**/*.{h,m,mm,swift,hpp,cpp}'
end