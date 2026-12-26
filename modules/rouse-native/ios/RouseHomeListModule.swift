import ExpoModulesCore

public class RouseHomeListModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RouseHomeList")

    View(RouseHomeListView.self) {
      Events(
        "onPressTopCard",
        "onHideTopCard",
        "onUnpinTopCard",
        "onShowInfoTopCard",
        "onShareTopCard",
        "onDeleteTopCard",
        "onToggleEditTopItem",
        "onReorderTop",
        "onOpenList",
        "onNewList",
        "onPinList",
        "onShowInfoList",
        "onShareList",
        "onDeleteList",
        "onReorderLists"
      )

      Prop("topCards") { (view: RouseHomeListView, cards: [HomeTopCardRecord]) in
        view.topCards = cards
      }

      Prop("editTopItems") { (view: RouseHomeListView, items: [HomeEditTopRecord]) in
        view.editTopItems = items
      }

      Prop("lists") { (view: RouseHomeListView, lists: [HomeListRowRecord]) in
        view.lists = lists
      }

      Prop("totalListCount") { (view: RouseHomeListView, count: Int) in
        view.totalListCount = count
      }

      Prop("editing") { (view: RouseHomeListView, editing: Bool) in
        if view.editing != editing {
          view.editing = editing
          view.needsEditingLayoutReload = true
        }
      }

      Prop("colorScheme") { (view: RouseHomeListView, scheme: String) in
        view.colorScheme = scheme
      }

      Prop("inkHex") { (view: RouseHomeListView, hex: String) in
        view.inkHex = hex
      }

      Prop("inkSecondaryHex") { (view: RouseHomeListView, hex: String) in
        view.inkSecondaryHex = hex
      }

      Prop("blueHex") { (view: RouseHomeListView, hex: String) in
        view.blueHex = hex
      }

      Prop("blueSoftHex") { (view: RouseHomeListView, hex: String) in
        view.blueSoftHex = hex
      }

      Prop("dangerHex") { (view: RouseHomeListView, hex: String) in
        view.dangerHex = hex
      }

      Prop("checkboxHex") { (view: RouseHomeListView, hex: String) in
        view.checkboxHex = hex
      }

      OnViewDidUpdateProps { (view: RouseHomeListView) in
        view.reloadAll()
      }
    }
  }
}
