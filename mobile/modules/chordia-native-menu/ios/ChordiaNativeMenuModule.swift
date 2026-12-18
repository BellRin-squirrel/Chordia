import ExpoModulesCore
import UIKit

private enum ChordiaMenuBuilder {
  static func buildMenu(
    from items: [[String: String]],
    onSelect: @escaping (String) -> Void
  ) -> UIMenu {
    var sections: [[UIMenuElement]] = [[]]

    for item in items {
      let key = item["key"] ?? ""
      let title = item["title"] ?? ""
      if key.isEmpty || title.isEmpty { continue }

      if item["dividerBefore"] == "true" && !(sections.last?.isEmpty ?? true) {
        sections.append([])
      }

      let icon = item["icon"].flatMap { UIImage(systemName: $0) }
      let isDestructive = item["destructive"] == "true"
      let attributes: UIMenuElement.Attributes = isDestructive ? [.destructive] : []

      let action = UIAction(title: title, image: icon, attributes: attributes) { _ in
        onSelect(key)
      }

      sections[sections.count - 1].append(action)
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

    button.showsMenuAsPrimaryAction = true
    button.backgroundColor = .clear
    addSubview(button)

    updateAppearance()
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    button.frame = bounds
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
      var config = UIButton.Configuration.plain()
      config.image = image
      config.baseForegroundColor = iconTintColor
      config.cornerStyle = .capsule
      config.background.backgroundColor = buttonBgColor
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

  private func makePreviewParameters() -> UIPreviewParameters {
    let params = UIPreviewParameters()
    if let bg = previewBgColor {
      params.backgroundColor = bg
    }
    params.visiblePath = UIBezierPath(roundedRect: bounds, cornerRadius: 16)
    return params
  }

  public func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    configurationForMenuAtLocation location: CGPoint
  ) -> UIContextMenuConfiguration? {
    guard !currentItems.isEmpty, window != nil else {
      return nil
    }
    window?.endEditing(true)
    return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in
      guard let self = self else { return UIMenu() }
      return ChordiaMenuBuilder.buildMenu(from: self.currentItems) { [weak self] key in
        self?.onMenuItemSelected(["key": key])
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
}

public final class ChordiaNativeMenuModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ChordiaNativeMenu")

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
    }
  }
}