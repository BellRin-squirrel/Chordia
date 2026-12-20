import ExpoModulesCore
import UIKit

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
        let subActions: [UIAction] = subItems.compactMap { sub in
          let subKey = sub["key"] ?? ""
          let subTitle = sub["title"] ?? ""
          if subKey.isEmpty || subTitle.isEmpty { return nil }
          let subIcon = sub["icon"].flatMap { UIImage(systemName: $0) }
          let isSubDestructive = sub["destructive"] == "true"
          let subAttrs: UIMenuElement.Attributes = isSubDestructive ? [.destructive] : []
          return UIAction(title: subTitle, image: subIcon, attributes: subAttrs) { _ in
            onSelect(subKey)
          }
        }
        let subMenu = UIMenu(title: title, image: icon, children: subActions)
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

  // Fabric が追跡する self ではなく、この内側コンテナを持ち上げることでアンマウント時のインデックスズレを防ぐ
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

  // 長押しメニュー確定時に React Native 側の進行中タッチ（onPress 等）を確実にキャンセルする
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
  private func findTopViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .filter { $0.activationState == .foregroundActive || $0.activationState == .foregroundInactive }
    let keyWindow = scenes
      .flatMap { $0.windows }
      .first { $0.isKeyWindow } ?? scenes.flatMap { $0.windows }.first
    var top = keyWindow?.rootViewController
    while let presented = top?.presentedViewController {
      top = presented
    }
    return top
  }

  public func definition() -> ModuleDefinition {
    Name("ChordiaNativeMenu")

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
        guard let rootVC = self.findTopViewController() else {
          promise.resolve(nil)
          return
        }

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

        let initialTrimmed = (defaultValue ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        confirmAction.isEnabled = !initialTrimmed.isEmpty

        alert.addTextField { textField in
          textField.placeholder = placeholder
          textField.text = defaultValue
          textField.clearButtonMode = .whileEditing
          textField.returnKeyType = .done
          observer = NotificationCenter.default.addObserver(
            forName: UITextField.textDidChangeNotification,
            object: textField,
            queue: .main
          ) { [weak confirmAction, weak textField] _ in
            let currentText = textField?.text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            confirmAction?.isEnabled = !currentText.isEmpty
          }
        }

        alert.addAction(cancelAction)
        alert.addAction(confirmAction)
        alert.preferredAction = confirmAction
        rootVC.present(alert, animated: true)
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