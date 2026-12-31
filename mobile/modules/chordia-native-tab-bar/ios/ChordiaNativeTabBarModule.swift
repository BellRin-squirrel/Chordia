import ExpoModulesCore
import UIKit

public final class ChordiaNativeTabBarView: ExpoView, UITabBarDelegate {
  let onTabSelected = EventDispatcher()

  private let tabBar = UITabBar()
  private var selectedKey: String?

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)

    tabBar.translatesAutoresizingMaskIntoConstraints = false
    tabBar.delegate = self
    addSubview(tabBar)

    NSLayoutConstraint.activate([
      tabBar.leadingAnchor.constraint(equalTo: leadingAnchor),
      tabBar.trailingAnchor.constraint(equalTo: trailingAnchor),
      tabBar.topAnchor.constraint(equalTo: topAnchor),
      tabBar.bottomAnchor.constraint(equalTo: bottomAnchor)
    ])
  }

  func setTabs(_ tabs: [[String: String]]) {
    tabBar.items = tabs.map { tab in
      let item = UITabBarItem(
        title: tab["title"],
        image: tab["icon"].flatMap { UIImage(systemName: $0) },
        selectedImage: tab["selectedIcon"].flatMap { UIImage(systemName: $0) }
      )
      item.accessibilityIdentifier = tab["key"]
      return item
    }
    updateSelectedItem()
  }

  func setSelectedKey(_ key: String?) {
    selectedKey = key
    updateSelectedItem()
  }

  func setTabTintColor(_ color: UIColor?) {
    tabBar.tintColor = color
  }

  func setUnselectedTintColor(_ color: UIColor?) {
    tabBar.unselectedItemTintColor = color
  }

  private func updateSelectedItem() {
    guard let selectedKey else { return }
    tabBar.selectedItem = tabBar.items?.first {
      $0.accessibilityIdentifier == selectedKey
    }
  }

  public func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
    guard let key = item.accessibilityIdentifier else { return }
    selectedKey = key
    onTabSelected(["key": key])
  }
}

public final class ChordiaNativeSegmentedControlView: ExpoView {
  let onSegmentSelected = EventDispatcher()

  private let segmentedControl = UISegmentedControl()
  private var items: [[String: String]] = []
  private var currentKeys: [String] = []
  private var selectedKey: String?

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)

    segmentedControl.translatesAutoresizingMaskIntoConstraints = false
    segmentedControl.addTarget(self, action: #selector(handleValueChanged), for: .valueChanged)
    addSubview(segmentedControl)

    NSLayoutConstraint.activate([
      segmentedControl.leadingAnchor.constraint(equalTo: leadingAnchor),
      segmentedControl.trailingAnchor.constraint(equalTo: trailingAnchor),
      segmentedControl.topAnchor.constraint(equalTo: topAnchor),
      segmentedControl.bottomAnchor.constraint(equalTo: bottomAnchor)
    ])
  }

  func setItems(_ nextItems: [[String: String]]) {
    if items == nextItems && segmentedControl.numberOfSegments == nextItems.count {
      return
    }
    items = nextItems
    currentKeys = nextItems.map { $0["key"] ?? "" }
    segmentedControl.removeAllSegments()
    for (index, item) in nextItems.enumerated() {
      segmentedControl.insertSegment(withTitle: item["title"] ?? "", at: index, animated: false)
    }
    updateSelectedIndex()
  }

  func setSelectedKey(_ key: String?) {
    selectedKey = key
    updateSelectedIndex()
  }

  func setTintColorProp(_ color: UIColor?) {
    segmentedControl.selectedSegmentTintColor = color
  }

  func setSelectedTextColor(_ color: UIColor?) {
    let resolved = color ?? .label
    segmentedControl.setTitleTextAttributes(
      [.foregroundColor: resolved, .font: UIFont.systemFont(ofSize: 13, weight: .semibold)],
      for: .selected
    )
  }

  func setUnselectedTextColor(_ color: UIColor?) {
    let resolved = color ?? .label
    segmentedControl.setTitleTextAttributes(
      [.foregroundColor: resolved, .font: UIFont.systemFont(ofSize: 13, weight: .semibold)],
      for: .normal
    )
  }

  func setColorScheme(_ scheme: String?) {
    if scheme == "dark" {
      segmentedControl.overrideUserInterfaceStyle = .dark
    } else if scheme == "light" {
      segmentedControl.overrideUserInterfaceStyle = .light
    } else {
      segmentedControl.overrideUserInterfaceStyle = .unspecified
    }
  }

  func setApportionsByContent(_ apportions: Bool?) {
    segmentedControl.apportionsSegmentWidthsByContent = apportions ?? false
  }

  private func updateSelectedIndex() {
    guard let key = selectedKey, let idx = currentKeys.firstIndex(of: key) else {
      return
    }
    if segmentedControl.selectedSegmentIndex != idx {
      segmentedControl.selectedSegmentIndex = idx
    }
  }

  @objc private func handleValueChanged() {
    let idx = segmentedControl.selectedSegmentIndex
    guard idx >= 0 && idx < currentKeys.count else { return }
    let key = currentKeys[idx]
    selectedKey = key
    onSegmentSelected(["key": key])
  }
}

public final class ChordiaNativeTabBarModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ChordiaNativeTabBar")

    Constants([
      "supportsSegmentedControl": true,
      "supportsApportionsByContent": true
    ])

    View(ChordiaNativeTabBarView.self) {
      ViewName("NativeTabBar")

      Events("onTabSelected")

      Prop("tabs") { (view, tabs: [[String: String]]?) in
        view.setTabs(tabs ?? [])
      }

      Prop("selectedKey") { (view, key: String?) in
        view.setSelectedKey(key)
      }

      Prop("tintColor") { (view, color: UIColor?) in
        view.setTabTintColor(color)
      }

      Prop("unselectedTintColor") { (view, color: UIColor?) in
        view.setUnselectedTintColor(color)
      }
    }

    View(ChordiaNativeSegmentedControlView.self) {
      ViewName("NativeSegmentedControl")

      Events("onSegmentSelected")

      Prop("items") { (view, items: [[String: String]]?) in
        view.setItems(items ?? [])
      }

      Prop("selectedKey") { (view, key: String?) in
        view.setSelectedKey(key)
      }

      Prop("tintColor") { (view, color: UIColor?) in
        view.setTintColorProp(color)
      }

      Prop("selectedTextColor") { (view, color: UIColor?) in
        view.setSelectedTextColor(color)
      }

      Prop("unselectedTextColor") { (view, color: UIColor?) in
        view.setUnselectedTextColor(color)
      }

      Prop("colorScheme") { (view, scheme: String?) in
        view.setColorScheme(scheme)
      }

      Prop("apportionsByContent") { (view, apportions: Bool?) in
        view.setApportionsByContent(apportions)
      }
    }
  }
}