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
}

public final class ChordiaNativeMenuView: ExpoView {
  let onMenuItemSelected = EventDispatcher()

  private let button = UIButton(type: .system)
  private var currentItems: [[String: String]] = []
  private var iconName: String = "ellipsis"
  private var iconSize: Double = 16.0
  private var iconTintColor: UIColor = .label
  private var buttonBgColor: UIColor = .clear

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)

    button.translatesAutoresizingMaskIntoConstraints = false
    button.showsMenuAsPrimaryAction = true
    button.backgroundColor = .clear
    addSubview(button)

    NSLayoutConstraint.activate([
      button.leadingAnchor.constraint(equalTo: leadingAnchor),
      button.trailingAnchor.constraint(equalTo: trailingAnchor),
      button.topAnchor.constraint(equalTo: topAnchor),
      button.bottomAnchor.constraint(equalTo: bottomAnchor)
    ])

    updateAppearance()
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    if #unavailable(iOS 15.0) {
      let radius = min(bounds.width, bounds.height) / 2.0
      if button.layer.cornerRadius != radius {
        button.layer.cornerRadius = radius
        button.clipsToBounds = true
      }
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

  func setTintColorProp(_ color: UIColor?) {
    iconTintColor = color ?? .label
    updateAppearance()
  }

  func setButtonBackgroundColor(_ color: UIColor?) {
    buttonBgColor = color ?? .clear
    updateAppearance()
  }

  private func updateAppearance() {
    let symbolConfig = UIImage.SymbolConfiguration(pointSize: CGFloat(iconSize), weight: .medium)
    let image = UIImage(systemName: iconName, withConfiguration: symbolConfig)

    if #available(iOS 15.0, *) {
      var config = UIButton.Configuration.filled()
      config.image = image
      config.baseForegroundColor = iconTintColor
      config.baseBackgroundColor = buttonBgColor
      config.cornerStyle = .capsule
      config.contentInsets = .zero
      button.backgroundColor = .clear
      button.configuration = config
    } else {
      button.setImage(image, for: .normal)
      button.tintColor = iconTintColor
      button.backgroundColor = buttonBgColor
    }
  }
}

public final class ChordiaNativeContextMenuView: ExpoView, UIContextMenuInteractionDelegate {
  let onMenuItemSelected = EventDispatcher()
  let onPreviewPress = EventDispatcher()

  private var currentItems: [[String: String]] = []
  private var previewBgColor: UIColor?
  private var previewCornerRadius: Double = 16.0
  private var pendingActionKey: String?

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    let interaction = UIContextMenuInteraction(delegate: self)
    addInteraction(interaction)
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

  private func makePreviewParameters() -> UIPreviewParameters {
    let params = UIPreviewParameters()
    if let bg = previewBgColor {
      params.backgroundColor = bg
    }
    params.visiblePath = UIBezierPath(roundedRect: bounds, cornerRadius: CGFloat(previewCornerRadius))
    return params
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    configurationForMenuAtLocation location: CGPoint
  ) -> UIContextMenuConfiguration? {
    guard !currentItems.isEmpty, window != nil else {
      return nil
    }
    pendingActionKey = nil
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
    guard window != nil else { return nil }
    return UITargetedPreview(view: self, parameters: makePreviewParameters())
  }

  @available(iOS 16.0, *)
  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    configuration: UIContextMenuConfiguration,
    dismissalPreviewForItemWithIdentifier identifier: NSCopying
  ) -> UITargetedPreview? {
    guard window != nil else { return nil }
    return UITargetedPreview(view: self, parameters: makePreviewParameters())
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    previewForHighlightingMenuWithConfiguration configuration: UIContextMenuConfiguration
  ) -> UITargetedPreview? {
    guard window != nil else { return nil }
    return UITargetedPreview(view: self, parameters: makePreviewParameters())
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    previewForDismissingMenuWithConfiguration configuration: UIContextMenuConfiguration
  ) -> UITargetedPreview? {
    guard window != nil else { return nil }
    return UITargetedPreview(view: self, parameters: makePreviewParameters())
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

      Prop("tintColor") { (view, color: UIColor?) in
        view.setTintColorProp(color)
      }

      Prop("buttonBackgroundColor") { (view, color: UIColor?) in
        view.setButtonBackgroundColor(color)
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