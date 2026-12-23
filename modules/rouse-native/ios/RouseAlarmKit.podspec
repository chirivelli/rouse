Pod::Spec.new do |s|
  s.name           = 'RouseAlarmKit'
  s.version        = '1.0.0'
  s.summary        = 'Native iOS AlarmKit integration for Rouse'
  s.description    = 'Schedules native iOS 26+ AlarmKit alarms with customizable snooze intervals.'
  s.author         = 'Rouse'
  s.homepage       = 'https://rouse.app'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
