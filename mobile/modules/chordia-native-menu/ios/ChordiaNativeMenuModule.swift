import ExpoModulesCore
import UIKit

public final class ChordiaNativeMenuView: ExpoView {
  let onMenuItemSelected = EventDispatcher()

  private let button = UIButton(type: .system)
  private var currentItems: [[String: String]] = []
  private var iconName: String = "ellipsis"
  private var iconSize: Double = 16.0
  private var iconTintColor: UIColor = .label

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)

    button.translatesAutoresizingMaskIntoConstraints = false
    button.showsMenuAsPrimaryAction = true
    button.clipsToBounds = true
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
    let radius = min(bounds.width, bounds.height) / 2.0
    if button.layer.cornerRadius != radius {
      button.layer.cornerRadius = radius
    }
  }

  func setItems(_ items: [[String: String]]) {
    if items == currentItems && button.menu != nil {
      return
    }
    currentItems = items
    rebuildMenu()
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
    button.backgroundColor = color ?? .clear
  }

  private func updateAppearance() {
    let symbolConfig = UIImage.SymbolConfiguration(pointSize: CGFloat(iconSize), weight: .medium)
    let image = UIImage(systemName: iconName, withConfiguration: symbolConfig)

    if #available(iOS 15.0, *) {
      var config = UIButton.Configuration.plain()
      config.image = image
      config.baseForegroundColor = iconTintColor
      config.contentInsets = .zero
      button.configuration = config
    } else {
      button.setImage(image, for: .normal)
      button.tintColor = iconTintColor
    }
  }

  private func rebuildMenu() {
    var sections: [[UIMenuElement]] = [[]]

    for item in currentItems {
      let key = item["key"] ?? ""
      let title = item["title"] ?? ""
      if key.isEmpty || title.isEmpty { continue }

      if item["dividerBefore"] == "true" && !(sections.last?.isEmpty ?? true) {
        sections.append([])
      }

      let icon = item["icon"].flatMap { UIImage(systemName: $0) }
      let isDestructive = item["destructive"] == "true"
      let attributes: UIMenuElement.Attributes = isDestructive ? [.destructive] : []

      let action = UIAction(title: title, image: icon, attributes: attributes) { [weak self] _ in
        self?.onMenuItemSelected(["key": key])
      }

      sections[sections.count - 1].append(action)
    }

    let menuChildren: [UIMenuElement] = sections
      .filter { !$0.isEmpty }
      .map { group in
        if sections.count == 1 {
          return UIMenu(title: "", options: .displayInline, children: group)
        }
        return UIMenu(title: "", options: .displayInline, children: group)
      }

    if menuChildren.count == 1, let singleGroup = menuChildren.first as? UIMenu {
      button.menu = UIMenu(title: "", children: singleGroup.children)
    } else {
      button.menu = UIMenu(title: "", children: menuChildren)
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
  }
}