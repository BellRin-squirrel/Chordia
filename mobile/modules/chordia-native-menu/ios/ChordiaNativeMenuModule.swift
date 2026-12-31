import Darwin
import ExpoModulesCore
import Network
import UIKit

private final class ChordiaLocalNetworkPermissionRequester {
  static let shared = ChordiaLocalNetworkPermissionRequester()

  private var isRequesting = false
  private var callbacks: [(String) -> Void] = []
  private var browser: NWBrowser?
  private var timeoutWorkItem: DispatchWorkItem?
  private var readyGraceWorkItem: DispatchWorkItem?
  private var resignObserver: NSObjectProtocol?
  private var activeObserver: NSObjectProtocol?
  private var sawResignActive = false

  private init() {}

  func request(completion: @escaping (String) -> Void) {
    DispatchQueue.main.async { [weak self] in
      guard let self = self else {
        completion("unknown")
        return
      }

      if UIApplication.shared.applicationState != .active {
        completion("inactive")
        return
      }

      self.callbacks.append(completion)
      if self.isRequesting {
        return
      }

      self.isRequesting = true
      self.sawResignActive = false
      self.startDiscovery()
    }
  }

  private func startDiscovery() {
    DispatchQueue.global(qos: .utility).async {
      self.triggerUDPSockets()
    }

    resignObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.willResignActiveNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      guard let self = self, self.isRequesting else { return }
      self.sawResignActive = true
      self.readyGraceWorkItem?.cancel()
      self.readyGraceWorkItem = nil
      self.scheduleTimeout(seconds: 30.0)
    }

    activeObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.didBecomeActiveNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      guard let self = self, self.isRequesting, self.sawResignActive else { return }
      self.scheduleTimeout(seconds: 1.5)
    }

    let params = NWParameters()
    params.includePeerToPeer = true
    let newBrowser = NWBrowser(for: .bonjour(type: "_http._tcp", domain: nil), using: params)
    browser = newBrowser

    newBrowser.stateUpdateHandler = { [weak self] state in
      guard let self = self, self.isRequesting else { return }

      switch state {
      case .ready:
        if self.sawResignActive && UIApplication.shared.applicationState == .active {
          self.finish(status: "granted")
          return
        }
        self.readyGraceWorkItem?.cancel()
        let work = DispatchWorkItem { [weak self] in
          guard let self = self, self.isRequesting else { return }
          if UIApplication.shared.applicationState == .active && !self.sawResignActive {
            self.finish(status: "granted")
          }
        }
        self.readyGraceWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3, execute: work)

      case .waiting(let error):
        if case .dns(let dnsErr) = error, dnsErr == -65570 {
          self.finish(status: "denied")
        }

      case .failed(let error):
        if case .dns(let dnsErr) = error, dnsErr == -65570 {
          self.finish(status: "denied")
        } else {
          self.finish(status: "unknown")
        }

      default:
        break
      }
    }

    scheduleTimeout(seconds: 2.0)
    newBrowser.start(queue: .main)
  }

  private func scheduleTimeout(seconds: TimeInterval) {
    timeoutWorkItem?.cancel()
    let work = DispatchWorkItem { [weak self] in
      guard let self = self, self.isRequesting else { return }
      self.finish(status: "unknown")
    }
    timeoutWorkItem = work
    DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: work)
  }

  private func finish(status: String) {
    guard isRequesting else { return }
    isRequesting = false

    timeoutWorkItem?.cancel()
    timeoutWorkItem = nil
    readyGraceWorkItem?.cancel()
    readyGraceWorkItem = nil

    if let obs = resignObserver {
      NotificationCenter.default.removeObserver(obs)
      resignObserver = nil
    }
    if let obs = activeObserver {
      NotificationCenter.default.removeObserver(obs)
      activeObserver = nil
    }

    browser?.stateUpdateHandler = nil
    browser?.cancel()
    browser = nil

    let pending = callbacks
    callbacks.removeAll()
    pending.forEach { $0(status) }
  }

  private func triggerUDPSockets() {
    var mcastSin = sockaddr_in()
    mcastSin.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    mcastSin.sin_family = sa_family_t(AF_INET)
    mcastSin.sin_port = in_port_t(5353).bigEndian
    mcastSin.sin_addr.s_addr = inet_addr("224.0.0.251")
    let mcastFd = Darwin.socket(AF_INET, SOCK_DGRAM, 0)
    if mcastFd >= 0 {
      withUnsafePointer(to: &mcastSin) {
        $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
          _ = Darwin.connect(mcastFd, saPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
        }
      }
      Darwin.close(mcastFd)
    }

    var ifaddr: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ifaddr) == 0, let firstAddr = ifaddr else { return }
    defer { freeifaddrs(ifaddr) }

    var ptr: UnsafeMutablePointer<ifaddrs>? = firstAddr
    while let current = ptr {
      let flags = Int32(current.pointee.ifa_flags)
      let isUp = (flags & IFF_UP) != 0
      let isLoopback = (flags & IFF_LOOPBACK) != 0

      if isUp && !isLoopback, let addr = current.pointee.ifa_addr {
        let family = addr.pointee.sa_family
        if family == UInt8(AF_INET) {
          var sin = addr.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { $0.pointee }
          let ipVal = UInt32(bigEndian: sin.sin_addr.s_addr)
          let isPrivateV4 =
            (ipVal & 0xFF00_0000) == 0x0A00_0000 ||
            (ipVal & 0xFFF0_0000) == 0xAC10_0000 ||
            (ipVal & 0xFFFF_0000) == 0xC0A8_0000 ||
            (ipVal & 0xFFFF_0000) == 0xA9FE_0000
          if isPrivateV4 {
            sin.sin_port = in_port_t(5353).bigEndian
            let fd = Darwin.socket(AF_INET, SOCK_DGRAM, 0)
            if fd >= 0 {
              withUnsafePointer(to: &sin) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                  _ = Darwin.connect(fd, saPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
                }
              }
              Darwin.close(fd)
            }
          }
        } else if family == UInt8(AF_INET6) {
          var sin6 = addr.withMemoryRebound(to: sockaddr_in6.self, capacity: 1) { $0.pointee }
          let b0 = sin6.sin6_addr.__u6_addr.__u6_addr8.0
          let b1 = sin6.sin6_addr.__u6_addr.__u6_addr8.1
          let isLinkLocalV6 = (b0 == 0xfe) && ((b1 & 0xc0) == 0x80)
          if isLinkLocalV6 {
            sin6.sin6_port = in_port_t(5353).bigEndian
            let fd = Darwin.socket(AF_INET6, SOCK_DGRAM, 0)
            if fd >= 0 {
              withUnsafePointer(to: &sin6) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                  _ = Darwin.connect(fd, saPtr, socklen_t(MemoryLayout<sockaddr_in6>.size))
                }
              }
              Darwin.close(fd)
            }
          }
        }
      }
      ptr = current.pointee.ifa_next
    }
  }
}

private enum ChordiaMenuBuilder {
  static func buildMenu(
    from items: [[String: String]],
    onSelect: @escaping (String) -> Void
  ) -> UIMenu {
    var sections: [[UIMenuElement]] = [[]]
    var childrenByParent: [String: [[String: String]]] = [:]

    for item in items {
      if let parentKey = item["parentKey"], !parentKey.isEmpty {
        childrenByParent[parentKey, default: []].append(item)
      }
    }

    for item in items {
      if let parentKey = item["parentKey"], !parentKey.isEmpty {
        continue
      }
      let key = item["key"] ?? ""
      let title = item["title"] ?? ""
      if key.isEmpty || title.isEmpty { continue }

      if item["dividerBefore"] == "true" && !(sections.last?.isEmpty ?? true) {
        sections.append([])
      }

      let icon = item["icon"].flatMap { UIImage(systemName: $0) }

      if item["isSubmenu"] == "true" {
        let subItems = childrenByParent[key] ?? []
        var subSections: [[UIMenuElement]] = [[]]
        for sub in subItems {
          let subKey = sub["key"] ?? ""
          let subTitle = sub["title"] ?? ""
          if subKey.isEmpty || subTitle.isEmpty { continue }

          if sub["dividerBefore"] == "true" && !(subSections.last?.isEmpty ?? true) {
            subSections.append([])
          }

          let subIcon = sub["icon"].flatMap { UIImage(systemName: $0) }
          let isSubDestructive = sub["destructive"] == "true"
          let subAttrs: UIMenuElement.Attributes = isSubDestructive ? [.destructive] : []
          let subAction = UIAction(title: subTitle, image: subIcon, attributes: subAttrs) { _ in
            onSelect(subKey)
          }
          subSections[subSections.count - 1].append(subAction)
        }

        let subMenuGroups: [UIMenuElement] = subSections
          .filter { !$0.isEmpty }
          .map { UIMenu(title: "", options: .displayInline, children: $0) }
        let subMenuChildren: [UIMenuElement]
        if subMenuGroups.count == 1, let singleGroup = subMenuGroups.first as? UIMenu {
          subMenuChildren = singleGroup.children
        } else {
          subMenuChildren = subMenuGroups
        }

        let subMenu = UIMenu(title: title, image: icon, children: subMenuChildren)
        sections[sections.count - 1].append(subMenu)
      } else {
        let isDestructive = item["destructive"] == "true"
        let attributes: UIMenuElement.Attributes = isDestructive ? [.destructive] : []
        let action = UIAction(title: title, image: icon, attributes: attributes) { _ in
          onSelect(key)
        }
        sections[sections.count - 1].append(action)
      }
    }

    let menuChildren: [UIMenuElement] = sections
      .filter { !$0.isEmpty }
      .map { group in
        return UIMenu(title: "", options: .displayInline, children: group)
      }

    if menuChildren.count == 1, let singleGroup = menuChildren.first as? UIMenu {
      return UIMenu(title: "", children: singleGroup.children)
    }
    return UIMenu(title: "", children: menuChildren)
  }

  static func parseColor(_ raw: String?) -> UIColor? {
    guard let str = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !str.isEmpty else {
      return nil
    }
    if str == "transparent" || str == "clear" {
      return .clear
    }
    if str.hasPrefix("#") {
      let hex = String(str.dropFirst())
      var value: UInt64 = 0
      guard Scanner(string: hex).scanHexInt64(&value) else { return nil }
      switch hex.count {
      case 3:
        let r = CGFloat((value >> 8) & 0xF) / 15.0
        let g = CGFloat((value >> 4) & 0xF) / 15.0
        let b = CGFloat(value & 0xF) / 15.0
        return UIColor(red: r, green: g, blue: b, alpha: 1.0)
      case 6:
        let r = CGFloat((value >> 16) & 0xFF) / 255.0
        let g = CGFloat((value >> 8) & 0xFF) / 255.0
        let b = CGFloat(value & 0xFF) / 255.0
        return UIColor(red: r, green: g, blue: b, alpha: 1.0)
      case 8:
        let r = CGFloat((value >> 24) & 0xFF) / 255.0
        let g = CGFloat((value >> 16) & 0xFF) / 255.0
        let b = CGFloat((value >> 8) & 0xFF) / 255.0
        let a = CGFloat(value & 0xFF) / 255.0
        return UIColor(red: r, green: g, blue: b, alpha: a)
      default:
        return nil
      }
    }
    if str.lowercased().hasPrefix("rgb") {
      let inner = str
        .replacingOccurrences(of: "rgba(", with: "", options: .caseInsensitive)
        .replacingOccurrences(of: "rgb(", with: "", options: .caseInsensitive)
        .replacingOccurrences(of: ")", with: "")
      let parts = inner.split(separator: ",").map {
        Double($0.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 0.0
      }
      if parts.count >= 3 {
        let r = CGFloat(max(0.0, min(255.0, parts[0])) / 255.0)
        let g = CGFloat(max(0.0, min(255.0, parts[1])) / 255.0)
        let b = CGFloat(max(0.0, min(255.0, parts[2])) / 255.0)
        let a = parts.count >= 4 ? CGFloat(max(0.0, min(1.0, parts[3]))) : 1.0
        return UIColor(red: r, green: g, blue: b, alpha: a)
      }
    }
    return nil
  }
}

public final class ChordiaNativeMenuView: ExpoView {
  let onMenuItemSelected = EventDispatcher()

  private let bgView = UIView()
  private let iconView = UIImageView()
  private let button = UIButton(type: .custom)

  private var currentItems: [[String: String]] = []
  private var iconName: String = "ellipsis"
  private var iconSize: Double = 16.0
  private var iconColor: UIColor = .label
  private var buttonBgColor: UIColor = UIColor(white: 0.5, alpha: 0.1)

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)

    bgView.translatesAutoresizingMaskIntoConstraints = false
    bgView.isUserInteractionEnabled = false
    bgView.layer.masksToBounds = true

    iconView.translatesAutoresizingMaskIntoConstraints = false
    iconView.isUserInteractionEnabled = false
    iconView.contentMode = .center

    button.translatesAutoresizingMaskIntoConstraints = false
    button.showsMenuAsPrimaryAction = true
    button.backgroundColor = .clear
    button.layer.masksToBounds = true

    addSubview(bgView)
    addSubview(iconView)
    addSubview(button)

    NSLayoutConstraint.activate([
      bgView.leadingAnchor.constraint(equalTo: leadingAnchor),
      bgView.trailingAnchor.constraint(equalTo: trailingAnchor),
      bgView.topAnchor.constraint(equalTo: topAnchor),
      bgView.bottomAnchor.constraint(equalTo: bottomAnchor),

      iconView.leadingAnchor.constraint(equalTo: leadingAnchor),
      iconView.trailingAnchor.constraint(equalTo: trailingAnchor),
      iconView.topAnchor.constraint(equalTo: topAnchor),
      iconView.bottomAnchor.constraint(equalTo: bottomAnchor),

      button.leadingAnchor.constraint(equalTo: leadingAnchor),
      button.trailingAnchor.constraint(equalTo: trailingAnchor),
      button.topAnchor.constraint(equalTo: topAnchor),
      button.bottomAnchor.constraint(equalTo: bottomAnchor)
    ])

    updateAppearance()
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    let radius = min(bounds.width, bounds.height) / 2.0
    if bgView.layer.cornerRadius != radius {
      bgView.layer.cornerRadius = radius
    }
    if button.layer.cornerRadius != radius {
      button.layer.cornerRadius = radius
    }
  }

  func setItems(_ items: [[String: String]]) {
    if items == currentItems && button.menu != nil {
      return
    }
    currentItems = items
    button.menu = ChordiaMenuBuilder.buildMenu(from: items) { [weak self] key in
      self?.onMenuItemSelected(["key": key])
    }
  }

  func setIconName(_ name: String?) {
    let next = (name?.isEmpty == false) ? name! : "ellipsis"
    if next != iconName {
      iconName = next
      updateAppearance()
    }
  }

  func setIconSize(_ size: Double?) {
    let next = (size != nil && size! > 0) ? size! : 16.0
    if next != iconSize {
      iconSize = next
      updateAppearance()
    }
  }

  func setIconColorProp(_ colorStr: String?) {
    iconColor = ChordiaMenuBuilder.parseColor(colorStr) ?? .label
    updateAppearance()
  }

  func setButtonBackgroundColor(_ colorStr: String?) {
    buttonBgColor = ChordiaMenuBuilder.parseColor(colorStr) ?? UIColor(white: 0.5, alpha: 0.1)
    updateAppearance()
  }

  private func updateAppearance() {
    bgView.backgroundColor = buttonBgColor

    let symbolConfig = UIImage.SymbolConfiguration(pointSize: CGFloat(iconSize), weight: .medium)
    let symbolImage = UIImage(systemName: iconName, withConfiguration: symbolConfig)?
      .withRenderingMode(.alwaysTemplate)
    iconView.image = symbolImage
    iconView.tintColor = iconColor
  }
}

public final class ChordiaNativeContextMenuView: ExpoView, UIContextMenuInteractionDelegate {
  let onMenuItemSelected = EventDispatcher()
  let onPreviewPress = EventDispatcher()

  private let innerContainer = UIView()
  private var currentItems: [[String: String]] = []
  private var previewBgColor: UIColor?
  private var previewCornerRadius: Double = 16.0
  private var pendingActionKey: String?

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)

    innerContainer.backgroundColor = .clear
    innerContainer.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    innerContainer.frame = bounds
    addSubview(innerContainer)

    let interaction = UIContextMenuInteraction(delegate: self)
    innerContainer.addInteraction(interaction)
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    if innerContainer.superview === self {
      innerContainer.frame = bounds
    }
  }

  public override func mountChildComponentView(_ childComponentView: UIView, index: Int) {
    let safeIndex = min(max(0, index), innerContainer.subviews.count)
    innerContainer.insertSubview(childComponentView, at: safeIndex)
  }

  public override func unmountChildComponentView(_ childComponentView: UIView, index: Int) {
    childComponentView.removeFromSuperview()
  }

  func setItems(_ items: [[String: String]]) {
    currentItems = items
  }

  func setPreviewBackgroundColor(_ color: UIColor?) {
    previewBgColor = color
  }

  func setPreviewCornerRadius(_ radius: Double?) {
    previewCornerRadius = (radius != nil && radius! >= 0) ? radius! : 16.0
  }

  private func cancelReactTouchHandlers() {
    var current: UIView? = self
    while let view = current {
      if let recognizers = view.gestureRecognizers {
        for gr in recognizers {
          let className = String(describing: type(of: gr))
          if className.contains("RCT") && className.contains("TouchHandler") {
            if gr.isEnabled {
              gr.isEnabled = false
              gr.isEnabled = true
            }
          }
        }
      }
      current = view.superview
    }
  }

  private func makePreviewParameters() -> UIPreviewParameters {
    let params = UIPreviewParameters()
    if let bg = previewBgColor {
      params.backgroundColor = bg
    }
    params.visiblePath = UIBezierPath(
      roundedRect: innerContainer.bounds,
      cornerRadius: CGFloat(previewCornerRadius)
    )
    return params
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    configurationForMenuAtLocation location: CGPoint
  ) -> UIContextMenuConfiguration? {
    guard !currentItems.isEmpty, innerContainer.window != nil else {
      return nil
    }
    pendingActionKey = nil
    cancelReactTouchHandlers()
    window?.endEditing(true)
    return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in
      guard let self = self else { return UIMenu() }
      return ChordiaMenuBuilder.buildMenu(from: self.currentItems) { [weak self] key in
        self?.pendingActionKey = key
      }
    }
  }

  @available(iOS 16.0, *)
  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    configuration: UIContextMenuConfiguration,
    highlightPreviewForItemWithIdentifier identifier: NSCopying
  ) -> UITargetedPreview? {
    guard innerContainer.window != nil else { return nil }
    cancelReactTouchHandlers()
    return UITargetedPreview(view: innerContainer, parameters: makePreviewParameters())
  }

  @available(iOS 16.0, *)
  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    configuration: UIContextMenuConfiguration,
    dismissalPreviewForItemWithIdentifier identifier: NSCopying
  ) -> UITargetedPreview? {
    guard innerContainer.window != nil else { return nil }
    return UITargetedPreview(view: innerContainer, parameters: makePreviewParameters())
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    previewForHighlightingMenuWithConfiguration configuration: UIContextMenuConfiguration
  ) -> UITargetedPreview? {
    guard innerContainer.window != nil else { return nil }
    cancelReactTouchHandlers()
    return UITargetedPreview(view: innerContainer, parameters: makePreviewParameters())
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    previewForDismissingMenuWithConfiguration configuration: UIContextMenuConfiguration
  ) -> UITargetedPreview? {
    guard innerContainer.window != nil else { return nil }
    return UITargetedPreview(view: innerContainer, parameters: makePreviewParameters())
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    willDisplayMenuFor configuration: UIContextMenuConfiguration,
    animator: UIContextMenuInteractionAnimating?
  ) {
    cancelReactTouchHandlers()
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    willPerformPreviewActionForMenuWith configuration: UIContextMenuConfiguration,
    animator: UIContextMenuInteractionCommitAnimating
  ) {
    animator.addCompletion { [weak self] in
      self?.onPreviewPress([:])
    }
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    willEndFor configuration: UIContextMenuConfiguration,
    animator: UIContextMenuInteractionAnimating?
  ) {
    let keyToEmit = pendingActionKey
    pendingActionKey = nil
    guard let key = keyToEmit else { return }

    if let animator = animator {
      animator.addCompletion { [weak self] in
        self?.onMenuItemSelected(["key": key])
      }
    } else {
      onMenuItemSelected(["key": key])
    }
  }
}

public final class ChordiaNativeMenuModule: Module {
  private func findTopViewController() -> (vc: UIViewController?, isTransitioning: Bool) {
    let scenes = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .filter { $0.activationState == .foregroundActive || $0.activationState == .foregroundInactive }
    let keyWindow = scenes
      .flatMap { $0.windows }
      .first { $0.isKeyWindow } ?? scenes.flatMap { $0.windows }.first
    var top = keyWindow?.rootViewController
    while let presented = top?.presentedViewController {
      if presented.isBeingDismissed || presented.isBeingPresented {
        return (top, true)
      }
      top = presented
    }
    return (top, false)
  }

  private func presentViewControllerWithRetry(
    _ viewController: UIViewController,
    retriesLeft: Int,
    onFailure: @escaping () -> Void
  ) {
    let result = findTopViewController()
    if result.isTransitioning && retriesLeft > 0 {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
        self.presentViewControllerWithRetry(viewController, retriesLeft: retriesLeft - 1, onFailure: onFailure)
      }
      return
    }
    guard let topVC = result.vc else {
      onFailure()
      return
    }
    topVC.present(viewController, animated: true)
  }

  private func presentTextPromptInternal(
    title: String,
    message: String?,
    placeholder: String?,
    defaultValue: String?,
    confirmTitle: String,
    cancelTitle: String,
    allowEmpty: Bool,
    keyboardType: String?,
    promise: Promise
  ) {
    let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
    var observer: NSObjectProtocol?

    let cleanup = {
      if let obs = observer {
        NotificationCenter.default.removeObserver(obs)
        observer = nil
      }
    }

    let cancelAction = UIAlertAction(title: cancelTitle, style: .cancel) { _ in
      cleanup()
      promise.resolve(nil)
    }

    let confirmAction = UIAlertAction(title: confirmTitle, style: .default) { _ in
      cleanup()
      let text = alert.textFields?.first?.text ?? ""
      promise.resolve(text)
    }

    if !allowEmpty {
      let initialTrimmed = (defaultValue ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      confirmAction.isEnabled = !initialTrimmed.isEmpty
    }

    alert.addTextField { textField in
      textField.placeholder = placeholder
      textField.text = defaultValue
      textField.clearButtonMode = .whileEditing
      textField.returnKeyType = .done
      if keyboardType == "number-pad" || keyboardType == "numeric" {
        textField.keyboardType = .numberPad
      } else if keyboardType == "decimal-pad" {
        textField.keyboardType = .decimalPad
      }
      if !allowEmpty {
        observer = NotificationCenter.default.addObserver(
          forName: UITextField.textDidChangeNotification,
          object: textField,
          queue: .main
        ) { [weak confirmAction, weak textField] _ in
          let currentText = textField?.text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
          confirmAction?.isEnabled = !currentText.isEmpty
        }
      }
    }

    alert.addAction(cancelAction)
    alert.addAction(confirmAction)
    alert.preferredAction = confirmAction

    presentViewControllerWithRetry(alert, retriesLeft: 6) {
      cleanup()
      promise.resolve(nil)
    }
  }

  public func definition() -> ModuleDefinition {
    Name("ChordiaNativeMenu")

    AsyncFunction("requestLocalNetworkPermission") { (promise: Promise) in
      ChordiaLocalNetworkPermissionRequester.shared.request { status in
        promise.resolve(status)
      }
    }

    AsyncFunction("restartApp") { (promise: Promise) in
      DispatchQueue.main.async {
        NotificationCenter.default.post(
          name: NSNotification.Name("RCTTriggerReloadCommandNotification"),
          object: nil,
          userInfo: ["reason": "ChordiaReset"]
        )
        promise.resolve(true)
      }
    }

    AsyncFunction("showAlert") { (
      title: String,
      message: String?,
      buttons: [[String: String]],
      promise: Promise
    ) in
      DispatchQueue.main.async {
        let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)

        if buttons.isEmpty {
          alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
            promise.resolve(0)
          })
        } else {
          for (index, btn) in buttons.enumerated() {
            let btnTitle = (btn["text"]?.isEmpty == false) ? btn["text"]! : "OK"
            let styleStr = btn["style"] ?? "default"
            let actionStyle: UIAlertAction.Style
            if styleStr == "cancel" {
              actionStyle = .cancel
            } else if styleStr == "destructive" {
              actionStyle = .destructive
            } else {
              actionStyle = .default
            }
            alert.addAction(UIAlertAction(title: btnTitle, style: actionStyle) { _ in
              promise.resolve(index)
            })
          }
        }

        self.presentViewControllerWithRetry(alert, retriesLeft: 6) {
          promise.resolve(-1)
        }
      }
    }

    AsyncFunction("showTextPrompt") { (
      title: String,
      message: String?,
      placeholder: String?,
      defaultValue: String?,
      confirmTitle: String,
      cancelTitle: String,
      promise: Promise
    ) in
      DispatchQueue.main.async {
        self.presentTextPromptInternal(
          title: title,
          message: message,
          placeholder: placeholder,
          defaultValue: defaultValue,
          confirmTitle: confirmTitle,
          cancelTitle: cancelTitle,
          allowEmpty: false,
          keyboardType: nil,
          promise: promise
        )
      }
    }

    AsyncFunction("showTextInputAlert") { (
      title: String,
      message: String?,
      placeholder: String?,
      defaultValue: String?,
      confirmTitle: String,
      cancelTitle: String,
      allowEmpty: Bool,
      keyboardType: String?,
      promise: Promise
    ) in
      DispatchQueue.main.async {
        self.presentTextPromptInternal(
          title: title,
          message: message,
          placeholder: placeholder,
          defaultValue: defaultValue,
          confirmTitle: confirmTitle,
          cancelTitle: cancelTitle,
          allowEmpty: allowEmpty,
          keyboardType: keyboardType,
          promise: promise
        )
      }
    }

    View(ChordiaNativeMenuView.self) {
      ViewName("NativeMenuButton")

      Events("onMenuItemSelected")

      Prop("items") { (view, items: [[String: String]]?) in
        view.setItems(items ?? [])
      }

      Prop("iconName") { (view, iconName: String?) in
        view.setIconName(iconName)
      }

      Prop("iconSize") { (view, size: Double?) in
        view.setIconSize(size)
      }

      Prop("iconColor") { (view, colorStr: String?) in
        view.setIconColorProp(colorStr)
      }

      Prop("buttonBackgroundColor") { (view, colorStr: String?) in
        view.setButtonBackgroundColor(colorStr)
      }
    }

    View(ChordiaNativeContextMenuView.self) {
      ViewName("NativeContextMenu")

      Events("onMenuItemSelected", "onPreviewPress")

      Prop("items") { (view, items: [[String: String]]?) in
        view.setItems(items ?? [])
      }

      Prop("previewBackgroundColor") { (view, color: UIColor?) in
        view.setPreviewBackgroundColor(color)
      }

      Prop("previewCornerRadius") { (view, radius: Double?) in
        view.setPreviewCornerRadius(radius)
      }
    }
  }
}