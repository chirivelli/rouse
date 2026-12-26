import ExpoModulesCore
import UIKit

// MARK: - Data Records

struct HomeTopCardRecord: Record {
  @Field var key: String = ""
  @Field var kind: String = "smart" // "smart" | "list"
  @Field var label: String = ""
  @Field var count: Int = 0
  @Field var symbolName: String = "tray.fill"
  @Field var gradientStart: String = "#74B2F5"
  @Field var gradientEnd: String = "#3B82EB"
}

struct HomeEditTopRecord: Record {
  @Field var key: String = ""
  @Field var kind: String = "smart" // "smart" | "list"
  @Field var label: String = ""
  @Field var symbolName: String = "tray.fill"
  @Field var badgeColor: String = "#2F7CF6"
  @Field var enabled: Bool = true
}

struct HomeListRowRecord: Record {
  @Field var id: String = ""
  @Field var name: String = ""
  @Field var symbolName: String = "list.bullet"
  @Field var color: String = "#2F7CF6"
  @Field var count: Int = 0
}

// MARK: - Color Helper

private func colorFromHex(_ hex: String, fallback: UIColor = .systemBlue) -> UIColor {
  var cleaned = hex.trimmingCharacters(in: .whitespacesAndNewlines)
  if cleaned.hasPrefix("#") {
    cleaned.removeFirst()
  }
  guard cleaned.count == 6, let rgb = UInt64(cleaned, radix: 16) else {
    return fallback
  }
  let r = CGFloat((rgb >> 16) & 0xFF) / 255.0
  let g = CGFloat((rgb >> 8) & 0xFF) / 255.0
  let b = CGFloat(rgb & 0xFF) / 255.0
  return UIColor(red: r, green: g, blue: b, alpha: 1.0)
}

// MARK: - Cells & Supplementary Views

private final class TopGridCardCell: UICollectionViewCell {
  static let reuseId = "TopGridCardCell"

  private let gradientLayer = CAGradientLayer()
  private let iconView = UIImageView()
  private let countLabel = UILabel()
  private let titleLabel = UILabel()

  override init(frame: CGRect) {
    super.init(frame: frame)

    contentView.layer.cornerRadius = 16
    contentView.layer.cornerCurve = .continuous
    contentView.clipsToBounds = true

    gradientLayer.startPoint = CGPoint(x: 0.12, y: 0.0)
    gradientLayer.endPoint = CGPoint(x: 0.88, y: 1.0)
    contentView.layer.insertSublayer(gradientLayer, at: 0)

    iconView.contentMode = .scaleAspectFit
    iconView.tintColor = .white
    iconView.translatesAutoresizingMaskIntoConstraints = false

    countLabel.textColor = .white
    countLabel.textAlignment = .right
    if let desc = UIFont.systemFont(ofSize: 29, weight: .bold).fontDescriptor.withDesign(.rounded) {
      countLabel.font = UIFont(descriptor: desc, size: 29)
    } else {
      countLabel.font = UIFont.systemFont(ofSize: 29, weight: .bold)
    }
    countLabel.translatesAutoresizingMaskIntoConstraints = false

    titleLabel.textColor = .white
    titleLabel.font = UIFont.systemFont(ofSize: 17, weight: .semibold)
    titleLabel.lineBreakMode = .byTruncatingTail
    titleLabel.translatesAutoresizingMaskIntoConstraints = false

    contentView.addSubview(iconView)
    contentView.addSubview(countLabel)
    contentView.addSubview(titleLabel)

    NSLayoutConstraint.activate([
      iconView.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 13),
      iconView.topAnchor.constraint(equalTo: contentView.topAnchor, constant: 11),
      iconView.widthAnchor.constraint(lessThanOrEqualToConstant: 34),
      iconView.heightAnchor.constraint(lessThanOrEqualToConstant: 30),

      countLabel.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -13),
      countLabel.topAnchor.constraint(equalTo: contentView.topAnchor, constant: 9),
      countLabel.leadingAnchor.constraint(greaterThanOrEqualTo: iconView.trailingAnchor, constant: 8),

      titleLabel.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 13),
      titleLabel.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -13),
      titleLabel.bottomAnchor.constraint(equalTo: contentView.bottomAnchor, constant: -10),
    ])
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    gradientLayer.frame = contentView.bounds
    CATransaction.commit()
  }

  override var isHighlighted: Bool {
    didSet {
      UIView.animate(withDuration: 0.14) {
        self.contentView.alpha = self.isHighlighted ? 0.85 : 1.0
        self.transform = self.isHighlighted ? CGAffineTransform(scaleX: 0.98, y: 0.98) : .identity
      }
    }
  }

  func configure(with card: HomeTopCardRecord) {
    let start = colorFromHex(card.gradientStart)
    let end = colorFromHex(card.gradientEnd)
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    gradientLayer.colors = [start.cgColor, end.cgColor]
    CATransaction.commit()

    let pointSize: CGFloat = card.symbolName == "checkmark" ? 26 : 28
    let cfg = UIImage.SymbolConfiguration(pointSize: pointSize, weight: .semibold)
    iconView.image = UIImage(systemName: card.symbolName, withConfiguration: cfg)
      ?? UIImage(systemName: "list.bullet", withConfiguration: cfg)

    countLabel.text = "\(card.count)"
    titleLabel.text = card.label
    accessibilityLabel = "\(card.label), \(card.count) items"
  }
}

private final class ListRowCell: UICollectionViewListCell {
  static let reuseId = "ListRowCell"

  private let badgeView = UIView()
  private let badgeIcon = UIImageView()
  private let titleLabel = UILabel()
  private let countLabel = UILabel()
  private let chevronView = UIImageView()
  private let toggleButton = UIButton(type: .system)
  private let infoButton = UIButton(type: .system)
  private let editInfoDivider = UIView()

  private var badgeLeadingConstraint: NSLayoutConstraint!
  private var badgeLeadingListEditConstraint: NSLayoutConstraint!
  private var badgeLeadingEditConstraint: NSLayoutConstraint!
  private var titleTrailingInfoConstraint: NSLayoutConstraint!

  var onInfoTap: (() -> Void)?
  var onToggleTap: (() -> Void)?
  var onDeleteTap: (() -> Void)?

  override init(frame: CGRect) {
    super.init(frame: frame)

    toggleButton.translatesAutoresizingMaskIntoConstraints = false
    toggleButton.addTarget(self, action: #selector(handleToggle), for: .touchUpInside)

    badgeView.layer.cornerRadius = 16
    badgeView.clipsToBounds = true
    badgeView.translatesAutoresizingMaskIntoConstraints = false

    badgeIcon.contentMode = .scaleAspectFit
    badgeIcon.tintColor = .white
    badgeIcon.translatesAutoresizingMaskIntoConstraints = false
    badgeView.addSubview(badgeIcon)

    titleLabel.font = UIFont.systemFont(ofSize: 17, weight: .regular)
    titleLabel.lineBreakMode = .byTruncatingTail
    titleLabel.translatesAutoresizingMaskIntoConstraints = false

    countLabel.font = UIFont.systemFont(ofSize: 17, weight: .regular)
    countLabel.textAlignment = .right
    countLabel.setContentHuggingPriority(.required, for: .horizontal)
    countLabel.setContentCompressionResistancePriority(.required, for: .horizontal)
    countLabel.translatesAutoresizingMaskIntoConstraints = false

    let chevCfg = UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold)
    chevronView.image = UIImage(systemName: "chevron.right", withConfiguration: chevCfg)
    chevronView.contentMode = .scaleAspectFit
    chevronView.setContentHuggingPriority(.required, for: .horizontal)
    chevronView.translatesAutoresizingMaskIntoConstraints = false

    let infoCfg = UIImage.SymbolConfiguration(pointSize: 17.5, weight: .regular, scale: .medium)
    infoButton.setImage(UIImage(systemName: "info.circle", withConfiguration: infoCfg), for: .normal)
    infoButton.setPreferredSymbolConfiguration(infoCfg, forImageIn: .normal)
    infoButton.contentHorizontalAlignment = .center
    infoButton.contentVerticalAlignment = .center
    infoButton.translatesAutoresizingMaskIntoConstraints = false
    infoButton.addTarget(self, action: #selector(handleInfo), for: .touchUpInside)
    infoButton.isHidden = true

    editInfoDivider.backgroundColor = .separator
    editInfoDivider.isUserInteractionEnabled = false
    editInfoDivider.translatesAutoresizingMaskIntoConstraints = false
    editInfoDivider.isHidden = true

    contentView.addSubview(toggleButton)
    contentView.addSubview(badgeView)
    contentView.addSubview(titleLabel)
    contentView.addSubview(countLabel)
    contentView.addSubview(chevronView)
    contentView.addSubview(infoButton)
    contentView.addSubview(editInfoDivider)

    badgeLeadingConstraint = badgeView.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 20)
    badgeLeadingListEditConstraint = badgeView.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 17)
    badgeLeadingEditConstraint = badgeView.leadingAnchor.constraint(equalTo: toggleButton.trailingAnchor, constant: 15)
    titleTrailingInfoConstraint = titleLabel.trailingAnchor.constraint(lessThanOrEqualTo: infoButton.leadingAnchor, constant: -6)

    let hairlineWidth = 1.0 / max(UIScreen.main.scale, 1.0)

    NSLayoutConstraint.activate([
      contentView.heightAnchor.constraint(greaterThanOrEqualToConstant: 56),

      toggleButton.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 19),
      toggleButton.centerYAnchor.constraint(equalTo: contentView.centerYAnchor),
      toggleButton.widthAnchor.constraint(equalToConstant: 26),
      toggleButton.heightAnchor.constraint(equalToConstant: 26),

      badgeView.centerYAnchor.constraint(equalTo: contentView.centerYAnchor),
      badgeView.widthAnchor.constraint(equalToConstant: 32),
      badgeView.heightAnchor.constraint(equalToConstant: 32),

      badgeIcon.centerXAnchor.constraint(equalTo: badgeView.centerXAnchor),
      badgeIcon.centerYAnchor.constraint(equalTo: badgeView.centerYAnchor),

      titleLabel.leadingAnchor.constraint(equalTo: badgeView.trailingAnchor, constant: 16),
      titleLabel.centerYAnchor.constraint(equalTo: contentView.centerYAnchor),

      chevronView.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -20),
      chevronView.centerYAnchor.constraint(equalTo: contentView.centerYAnchor),

      countLabel.trailingAnchor.constraint(equalTo: chevronView.leadingAnchor, constant: -10),
      countLabel.centerYAnchor.constraint(equalTo: contentView.centerYAnchor),
      countLabel.leadingAnchor.constraint(greaterThanOrEqualTo: titleLabel.trailingAnchor, constant: 12),

      // Vertical hairline centered between (i) and the reorder grabber (matching Apple Reminders)
      editInfoDivider.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -12),
      editInfoDivider.topAnchor.constraint(equalTo: contentView.topAnchor),
      editInfoDivider.bottomAnchor.constraint(equalTo: contentView.bottomAnchor),
      editInfoDivider.widthAnchor.constraint(equalToConstant: hairlineWidth),

      // Compact (i) button (~21pt visual diameter) positioned ~12.5pt to the left of the divider
      infoButton.trailingAnchor.constraint(equalTo: editInfoDivider.leadingAnchor, constant: -5),
      infoButton.centerYAnchor.constraint(equalTo: contentView.centerYAnchor),
      infoButton.widthAnchor.constraint(equalToConstant: 36),
      infoButton.heightAnchor.constraint(equalToConstant: 44),
    ])

    badgeLeadingConstraint.isActive = true

    // Align inset separator directly under the list title
    separatorLayoutGuide.leadingAnchor.constraint(equalTo: titleLabel.leadingAnchor).isActive = true
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  @objc private func handleToggle() {
    onToggleTap?()
  }

  @objc private func handleInfo() {
    onInfoTap?()
  }

  func configureListRow(
    _ list: HomeListRowRecord,
    editing: Bool,
    isDark: Bool,
    blueHex: String,
    inkHex: String
  ) {
    toggleButton.isHidden = true
    badgeLeadingEditConstraint.isActive = false
    badgeLeadingConstraint.isActive = !editing
    badgeLeadingListEditConstraint.isActive = editing

    let cfg = UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold)
    badgeIcon.image = UIImage(systemName: list.symbolName, withConfiguration: cfg)
      ?? UIImage(systemName: "list.bullet", withConfiguration: cfg)
    badgeIcon.tintColor = .white
    badgeView.backgroundColor = colorFromHex(list.color)
    badgeView.alpha = 1.0

    titleLabel.text = list.name
    titleLabel.textColor = colorFromHex(inkHex, fallback: .label)
    titleLabel.alpha = 1.0

    countLabel.text = "\(list.count)"
    countLabel.textColor = isDark
      ? UIColor(red: 166/255, green: 173/255, blue: 184/255, alpha: 1)
      : UIColor(red: 142/255, green: 142/255, blue: 147/255, alpha: 1)
    chevronView.tintColor = isDark
      ? UIColor(red: 111/255, green: 119/255, blue: 133/255, alpha: 1)
      : UIColor(red: 196/255, green: 196/255, blue: 198/255, alpha: 1)
    let iosBlue = isDark
      ? UIColor(red: 10/255, green: 132/255, blue: 255/255, alpha: 1)
      : UIColor(red: 0/255, green: 122/255, blue: 255/255, alpha: 1)

    countLabel.isHidden = editing
    chevronView.isHidden = editing
    infoButton.isHidden = !editing
    editInfoDivider.isHidden = !editing
    infoButton.tintColor = iosBlue
    titleTrailingInfoConstraint.isActive = editing

    if editing {
      accessories = [
        .delete(displayed: .always, actionHandler: { [weak self] in
          self?.onDeleteTap?()
        }),
        .reorder(displayed: .always),
      ]
    } else {
      accessories = []
    }
  }

  func configureEditTopRow(
    _ item: HomeEditTopRecord,
    isDark: Bool,
    blueHex: String,
    dangerHex: String,
    checkboxHex: String,
    inkHex: String
  ) {
    let isSmart = item.kind == "smart"
    toggleButton.isHidden = false
    badgeLeadingConstraint.isActive = false
    badgeLeadingListEditConstraint.isActive = false
    badgeLeadingEditConstraint.isActive = true

    let iosBlue = isDark
      ? UIColor(red: 10/255, green: 132/255, blue: 255/255, alpha: 1)
      : UIColor(red: 0/255, green: 122/255, blue: 255/255, alpha: 1)
    let iosRed = isDark
      ? UIColor(red: 255/255, green: 69/255, blue: 58/255, alpha: 1)
      : UIColor(red: 255/255, green: 59/255, blue: 48/255, alpha: 1)

    let toggleCfg = UIImage.SymbolConfiguration(pointSize: 22, weight: .regular)
    if isSmart {
      let name = item.enabled ? "checkmark.circle.fill" : "circle"
      toggleButton.setImage(UIImage(systemName: name, withConfiguration: toggleCfg), for: .normal)
      toggleButton.tintColor = item.enabled ? iosBlue : colorFromHex(checkboxHex)
    } else {
      toggleButton.setImage(UIImage(systemName: "minus.circle.fill", withConfiguration: toggleCfg), for: .normal)
      toggleButton.tintColor = iosRed
    }

    let glyphCfg = UIImage.SymbolConfiguration(
      pointSize: 17,
      weight: item.symbolName == "checkmark" ? .bold : .semibold
    )
    badgeIcon.image = UIImage(systemName: item.symbolName, withConfiguration: glyphCfg)
      ?? UIImage(systemName: "list.bullet", withConfiguration: glyphCfg)
    badgeIcon.tintColor = .white
    badgeView.backgroundColor = colorFromHex(item.badgeColor)
    badgeView.alpha = 1.0

    titleLabel.text = item.label
    titleLabel.textColor = colorFromHex(inkHex, fallback: .label)
    titleLabel.alpha = 1.0

    countLabel.isHidden = true
    chevronView.isHidden = true
    infoButton.isHidden = isSmart
    editInfoDivider.isHidden = isSmart
    infoButton.tintColor = iosBlue
    titleTrailingInfoConstraint.isActive = !isSmart

    accessories = [.reorder(displayed: .always)]
  }

  func configureEmptyRow(
    editing: Bool,
    totalListCount: Int,
    isDark: Bool,
    blueHex: String,
    blueSoftHex: String,
    inkSecondaryHex: String
  ) {
    toggleButton.isHidden = true
    badgeLeadingEditConstraint.isActive = false
    badgeLeadingListEditConstraint.isActive = false
    badgeLeadingConstraint.isActive = true

    let cfg = UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold)
    badgeIcon.image = UIImage(systemName: "plus", withConfiguration: cfg)
    badgeIcon.tintColor = colorFromHex(blueHex)
    badgeView.backgroundColor = colorFromHex(blueSoftHex)
    badgeView.alpha = 1.0

    if editing {
      titleLabel.text = totalListCount > 0 ? "Add another list" : "Create your first list"
      titleLabel.textColor = colorFromHex(blueHex)
    } else {
      titleLabel.text = "New List"
      titleLabel.textColor = colorFromHex(inkSecondaryHex)
    }
    titleLabel.alpha = 1.0

    countLabel.isHidden = true
    chevronView.isHidden = editing
    infoButton.isHidden = true
    editInfoDivider.isHidden = true
    titleTrailingInfoConstraint.isActive = false
    chevronView.tintColor = isDark
      ? UIColor(red: 111/255, green: 119/255, blue: 133/255, alpha: 1)
      : UIColor(red: 196/255, green: 196/255, blue: 198/255, alpha: 1)
    accessories = []
  }
}

private final class SectionHeaderView: UICollectionReusableView {
  static let reuseId = "MyListsHeader"
  let titleLabel = UILabel()

  override init(frame: CGRect) {
    super.init(frame: frame)
    titleLabel.font = UIFont.systemFont(ofSize: 22, weight: .bold)
    titleLabel.translatesAutoresizingMaskIntoConstraints = false
    addSubview(titleLabel)
    NSLayoutConstraint.activate([
      titleLabel.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 22),
      titleLabel.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -16),
      titleLabel.topAnchor.constraint(equalTo: topAnchor, constant: 4),
      titleLabel.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -8),
    ])
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }
}

// MARK: - Native UIKit Home Collection View

public final class RouseHomeListView: ExpoView,
  UICollectionViewDataSource,
  UICollectionViewDelegate,
  UICollectionViewDragDelegate,
  UICollectionViewDropDelegate
{
  private var collectionView: UICollectionView!

  // Props
  var topCards: [HomeTopCardRecord] = []
  var editTopItems: [HomeEditTopRecord] = []
  var lists: [HomeListRowRecord] = []
  var totalListCount: Int = 0
  var editing: Bool = false
  var colorScheme: String = "light"
  var inkHex: String = "#1B1D21"
  var inkSecondaryHex: String = "#5D6470"
  var blueHex: String = "#2F7CF6"
  var blueSoftHex: String = "#E6EFFE"
  var dangerHex: String = "#E5484D"
  var checkboxHex: String = "#B7BCC5"

  // Events
  let onPressTopCard = EventDispatcher()
  let onHideTopCard = EventDispatcher()
  let onUnpinTopCard = EventDispatcher()
  let onShowInfoTopCard = EventDispatcher()
  let onShareTopCard = EventDispatcher()
  let onDeleteTopCard = EventDispatcher()
  let onToggleEditTopItem = EventDispatcher()
  let onReorderTop = EventDispatcher()

  let onOpenList = EventDispatcher()
  let onNewList = EventDispatcher()
  let onPinList = EventDispatcher()
  let onShowInfoList = EventDispatcher()
  let onShareList = EventDispatcher()
  let onDeleteList = EventDispatcher()
  let onReorderLists = EventDispatcher()

  private var isDark: Bool { colorScheme == "dark" }
  var needsEditingLayoutReload: Bool = false
  private var pendingReloadAfterDrag: Bool = false

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear

    collectionView = UICollectionView(frame: bounds, collectionViewLayout: makeLayout())
    collectionView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    collectionView.backgroundColor = .clear
    collectionView.showsVerticalScrollIndicator = false
    collectionView.alwaysBounceVertical = true
    collectionView.contentInsetAdjustmentBehavior = .automatic
    collectionView.contentInset = UIEdgeInsets(top: 0, left: 0, bottom: 110, right: 0)

    collectionView.dataSource = self
    collectionView.delegate = self
    collectionView.dragDelegate = self
    collectionView.dropDelegate = self
    collectionView.dragInteractionEnabled = true
    collectionView.reorderingCadence = .immediate

    collectionView.register(TopGridCardCell.self, forCellWithReuseIdentifier: TopGridCardCell.reuseId)
    collectionView.register(ListRowCell.self, forCellWithReuseIdentifier: ListRowCell.reuseId)
    collectionView.register(
      SectionHeaderView.self,
      forSupplementaryViewOfKind: UICollectionView.elementKindSectionHeader,
      withReuseIdentifier: SectionHeaderView.reuseId
    )

    addSubview(collectionView)
  }

  private func makeLayout() -> UICollectionViewCompositionalLayout {
    let layout = UICollectionViewCompositionalLayout { [weak self] sectionIndex, layoutEnv in
      guard let self else { return nil }

      if sectionIndex == 0 && !self.editing {
        // 2-column Apple Reminders smart/pinned tiles grid
        let itemSize = NSCollectionLayoutSize(
          widthDimension: .fractionalWidth(0.5),
          heightDimension: .absolute(81)
        )
        let item = NSCollectionLayoutItem(layoutSize: itemSize)

        let groupSize = NSCollectionLayoutSize(
          widthDimension: .fractionalWidth(1.0),
          heightDimension: .absolute(81)
        )
        let group = NSCollectionLayoutGroup.horizontal(
          layoutSize: groupSize,
          repeatingSubitem: item,
          count: 2
        )
        group.interItemSpacing = .fixed(8)

        let section = NSCollectionLayoutSection(group: group)
        section.interGroupSpacing = 8
        section.contentInsets = NSDirectionalEdgeInsets(top: 6, leading: 16, bottom: 24, trailing: 16)
        return section
      }

      // Native insetGrouped list for Section 0 (in Edit Mode) and Section 1 ("My Lists")
      var listConfig = UICollectionLayoutListConfiguration(appearance: .insetGrouped)
      listConfig.backgroundColor = .clear
      listConfig.showsSeparators = true

      if sectionIndex == 1 {
        listConfig.headerMode = .supplementary
        if !self.editing && !self.lists.isEmpty {
          listConfig.trailingSwipeActionsConfigurationProvider = { [weak self] indexPath in
            guard let self, indexPath.section == 1, indexPath.item < self.lists.count else {
              return nil
            }
            let target = self.lists[indexPath.item]
            let deleteAction = UIContextualAction(style: .destructive, title: "Delete") { _, _, completion in
              self.onDeleteList(["id": target.id])
              completion(true)
            }
            return UISwipeActionsConfiguration(actions: [deleteAction])
          }
        }
      }

      let section = NSCollectionLayoutSection.list(using: listConfig, layoutEnvironment: layoutEnv)
      if sectionIndex == 0 && self.editing {
        section.contentInsets = NSDirectionalEdgeInsets(top: 6, leading: 16, bottom: 20, trailing: 16)
      }
      return section
    }
    return layout
  }

  func reloadAll() {
    overrideUserInterfaceStyle = isDark ? .dark : .light
    if collectionView.hasActiveDrag || collectionView.hasActiveDrop {
      pendingReloadAfterDrag = true
      return
    }
    pendingReloadAfterDrag = false
    if needsEditingLayoutReload {
      needsEditingLayoutReload = false
      UIView.transition(
        with: collectionView,
        duration: 0.22,
        options: [.transitionCrossDissolve, .allowUserInteraction]
      ) {
        self.collectionView.isEditing = self.editing
        self.collectionView.collectionViewLayout = self.makeLayout()
        self.collectionView.reloadData()
        self.collectionView.layoutIfNeeded()
      }
      return
    }
    collectionView.reloadData()
  }

  private func flushPendingReloadIfNeeded() {
    guard pendingReloadAfterDrag,
          !collectionView.hasActiveDrag,
          !collectionView.hasActiveDrop else {
      return
    }
    reloadAll()
  }

  // MARK: - UICollectionViewDataSource

  public func numberOfSections(in collectionView: UICollectionView) -> Int {
    return 2
  }

  public func collectionView(_ collectionView: UICollectionView, numberOfItemsInSection section: Int) -> Int {
    if section == 0 {
      return editing ? editTopItems.count : topCards.count
    }
    return lists.isEmpty ? 1 : lists.count
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    cellForItemAt indexPath: IndexPath
  ) -> UICollectionViewCell {
    if indexPath.section == 0 && !editing {
      let cell = collectionView.dequeueReusableCell(
        withReuseIdentifier: TopGridCardCell.reuseId,
        for: indexPath
      ) as! TopGridCardCell
      if indexPath.item < topCards.count {
        cell.configure(with: topCards[indexPath.item])
      }
      return cell
    }

    let cell = collectionView.dequeueReusableCell(
      withReuseIdentifier: ListRowCell.reuseId,
      for: indexPath
    ) as! ListRowCell

    if indexPath.section == 0 && editing {
      let item = editTopItems[indexPath.item]
      cell.configureEditTopRow(
        item,
        isDark: isDark,
        blueHex: blueHex,
        dangerHex: dangerHex,
        checkboxHex: checkboxHex,
        inkHex: inkHex
      )
      cell.onToggleTap = { [weak self] in
        guard let self else { return }
        if item.kind == "smart" {
          self.onToggleEditTopItem(["key": item.key])
        } else {
          self.onUnpinTopCard(["key": item.key])
        }
      }
      cell.onInfoTap = { [weak self] in
        self?.onShowInfoTopCard(["key": item.key])
      }
      return cell
    }

    // Section 1: My Lists
    if lists.isEmpty {
      cell.configureEmptyRow(
        editing: editing,
        totalListCount: totalListCount,
        isDark: isDark,
        blueHex: blueHex,
        blueSoftHex: blueSoftHex,
        inkSecondaryHex: inkSecondaryHex
      )
      cell.onInfoTap = nil
      cell.onToggleTap = nil
      return cell
    }

    let list = lists[indexPath.item]
    cell.configureListRow(
      list,
      editing: editing,
      isDark: isDark,
      blueHex: blueHex,
      inkHex: inkHex
    )
    cell.onInfoTap = { [weak self] in
      self?.onShowInfoList(["id": list.id])
    }
    cell.onDeleteTap = { [weak self] in
      self?.onDeleteList(["id": list.id])
    }
    cell.onToggleTap = nil
    return cell
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    viewForSupplementaryElementOfKind kind: String,
    at indexPath: IndexPath
  ) -> UICollectionReusableView {
    let header = collectionView.dequeueReusableSupplementaryView(
      ofKind: kind,
      withReuseIdentifier: SectionHeaderView.reuseId,
      for: indexPath
    ) as! SectionHeaderView
    header.titleLabel.text = "My Lists"
    header.titleLabel.textColor = colorFromHex(inkHex, fallback: .label)
    return header
  }

  public func collectionView(_ collectionView: UICollectionView, canMoveItemAt indexPath: IndexPath) -> Bool {
    if indexPath.section == 0 {
      return editing ? !editTopItems.isEmpty : topCards.count > 1
    }
    return editing ? !lists.isEmpty : lists.count > 1
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    targetIndexPathForMoveOfItemFromOriginalIndexPath originalIndexPath: IndexPath,
    atCurrentIndexPath currentIndexPath: IndexPath,
    toProposedIndexPath proposedIndexPath: IndexPath
  ) -> IndexPath {
    if !editing {
      return originalIndexPath.section == proposedIndexPath.section
        ? proposedIndexPath
        : currentIndexPath
    }
    // Smart lists cannot be moved into Section 1 ("My Lists")
    if originalIndexPath.section == 0 && proposedIndexPath.section == 1 {
      let idx = currentIndexPath.section == 0 ? currentIndexPath.item : originalIndexPath.item
      if idx < editTopItems.count && editTopItems[idx].kind == "smart" {
        return currentIndexPath
      }
    }
    return proposedIndexPath
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    moveItemAt sourceIndexPath: IndexPath,
    to destinationIndexPath: IndexPath
  ) {
    // Cross-section move in Edit Mode: pin or unpin created lists
    if editing && sourceIndexPath.section != destinationIndexPath.section {
      if sourceIndexPath.section == 1 && destinationIndexPath.section == 0 {
        guard !lists.isEmpty, sourceIndexPath.item < lists.count else { return }
        let list = lists.remove(at: sourceIndexPath.item)
        let pinned = HomeEditTopRecord()
        pinned.key = "list:\(list.id)"
        pinned.kind = "list"
        pinned.label = list.name
        pinned.symbolName = list.symbolName
        pinned.badgeColor = list.color
        pinned.enabled = true
        let insertIdx = max(0, min(editTopItems.count, destinationIndexPath.item))
        editTopItems.insert(pinned, at: insertIdx)
        onPinList(["id": list.id, "toIndex": insertIdx])
        return
      }
      if sourceIndexPath.section == 0 && destinationIndexPath.section == 1 {
        guard sourceIndexPath.item < editTopItems.count else { return }
        let item = editTopItems[sourceIndexPath.item]
        guard item.kind == "list" else { return }
        editTopItems.remove(at: sourceIndexPath.item)
        let unpinned = HomeListRowRecord()
        unpinned.id = String(item.key.dropFirst("list:".count))
        unpinned.name = item.label
        unpinned.symbolName = item.symbolName
        unpinned.color = item.badgeColor
        unpinned.count = 0
        let insertIdx = max(0, min(lists.count, destinationIndexPath.item))
        lists.insert(unpinned, at: insertIdx)
        onUnpinTopCard(["key": item.key, "toIndex": insertIdx])
        return
      }
      return
    }

    guard sourceIndexPath.section == destinationIndexPath.section,
          sourceIndexPath.item != destinationIndexPath.item else {
      return
    }
    if sourceIndexPath.section == 0 {
      if editing {
        let moved = editTopItems.remove(at: sourceIndexPath.item)
        editTopItems.insert(moved, at: destinationIndexPath.item)
        onReorderTop([
          "fromIndex": sourceIndexPath.item,
          "toIndex": destinationIndexPath.item,
          "editing": true,
        ])
      } else {
        let moved = topCards.remove(at: sourceIndexPath.item)
        topCards.insert(moved, at: destinationIndexPath.item)
        onReorderTop([
          "fromIndex": sourceIndexPath.item,
          "toIndex": destinationIndexPath.item,
          "editing": false,
          "orderedKeys": topCards.map { $0.key },
        ])
      }
    } else if sourceIndexPath.section == 1 && !lists.isEmpty {
      let moved = lists.remove(at: sourceIndexPath.item)
      lists.insert(moved, at: destinationIndexPath.item)
      onReorderLists([
        "fromIndex": sourceIndexPath.item,
        "toIndex": destinationIndexPath.item,
      ])
    }
  }

  // MARK: - UICollectionViewDelegate (Selection & Context Menu)

  public func collectionView(_ collectionView: UICollectionView, didSelectItemAt indexPath: IndexPath) {
    collectionView.deselectItem(at: indexPath, animated: true)

    if indexPath.section == 0 {
      if editing {
        guard indexPath.item < editTopItems.count else { return }
        let item = editTopItems[indexPath.item]
        if item.kind == "smart" {
          onToggleEditTopItem(["key": item.key])
        } else {
          onShowInfoTopCard(["key": item.key])
        }
      } else {
        guard indexPath.item < topCards.count else { return }
        onPressTopCard(["key": topCards[indexPath.item].key])
      }
      return
    }

    // Section 1: My Lists
    if lists.isEmpty {
      onNewList([:])
      return
    }
    guard indexPath.item < lists.count else { return }
    let list = lists[indexPath.item]
    if editing {
      onShowInfoList(["id": list.id])
    } else {
      onOpenList(["id": list.id])
    }
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    contextMenuConfigurationForItemAt indexPath: IndexPath,
    point: CGPoint
  ) -> UIContextMenuConfiguration? {
    guard !editing else { return nil }

    if indexPath.section == 0 {
      guard indexPath.item < topCards.count else { return nil }
      let card = topCards[indexPath.item]
      return UIContextMenuConfiguration(identifier: indexPath as NSCopying, previewProvider: nil) { [weak self] _ in
        guard let self else { return nil }
        if card.kind == "smart" {
          let hide = UIAction(
            title: "Hide",
            image: UIImage(systemName: "eye.slash")
          ) { _ in
            self.onHideTopCard(["key": card.key])
          }
          return UIMenu(title: card.label, children: [hide])
        } else {
          let unpin = UIAction(title: "Unpin", image: UIImage(systemName: "pin.slash")) { _ in
            self.onUnpinTopCard(["key": card.key])
          }
          let info = UIAction(title: "Show List Info", image: UIImage(systemName: "info.circle")) { _ in
            self.onShowInfoTopCard(["key": card.key])
          }
          let share = UIAction(title: "Share List", image: UIImage(systemName: "square.and.arrow.up")) { _ in
            self.onShareTopCard(["key": card.key])
          }
          let del = UIAction(
            title: "Delete List",
            image: UIImage(systemName: "trash"),
            attributes: .destructive
          ) { _ in
            self.onDeleteTopCard(["key": card.key])
          }
          return UIMenu(title: "", children: [unpin, info, share, del])
        }
      }
    }

    if indexPath.section == 1 && !lists.isEmpty && indexPath.item < lists.count {
      let list = lists[indexPath.item]
      return UIContextMenuConfiguration(identifier: indexPath as NSCopying, previewProvider: nil) { [weak self] _ in
        guard let self else { return nil }
        let pin = UIAction(title: "Pin", image: UIImage(systemName: "pin")) { _ in
          self.onPinList(["id": list.id])
        }
        let info = UIAction(title: "Show List Info", image: UIImage(systemName: "info.circle")) { _ in
          self.onShowInfoList(["id": list.id])
        }
        let share = UIAction(title: "Share List", image: UIImage(systemName: "square.and.arrow.up")) { _ in
          self.onShareList(["id": list.id])
        }
        let del = UIAction(
          title: "Delete List",
          image: UIImage(systemName: "trash"),
          attributes: .destructive
        ) { _ in
          self.onDeleteList(["id": list.id])
        }
        return UIMenu(title: "", children: [pin, info, share, del])
      }
    }

    return nil
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    previewForHighlightingContextMenuWithConfiguration configuration: UIContextMenuConfiguration
  ) -> UITargetedPreview? {
    return targetedPreview(for: configuration)
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    previewForDismissingContextMenuWithConfiguration configuration: UIContextMenuConfiguration
  ) -> UITargetedPreview? {
    return targetedPreview(for: configuration)
  }

  private func targetedPreview(for configuration: UIContextMenuConfiguration) -> UITargetedPreview? {
    guard let indexPath = configuration.identifier as? IndexPath,
          indexPath.section == 0,
          let cell = collectionView.cellForItem(at: indexPath) else {
      return nil
    }
    let params = UIPreviewParameters()
    params.backgroundColor = .clear
    params.visiblePath = UIBezierPath(roundedRect: cell.contentView.bounds, cornerRadius: 16)
    return UITargetedPreview(view: cell.contentView, parameters: params)
  }

  // MARK: - UICollectionViewDragDelegate (Long-press ContextMenu -> Drag to Reorder!)

  public func collectionView(
    _ collectionView: UICollectionView,
    itemsForBeginning session: UIDragSession,
    at indexPath: IndexPath
  ) -> [UIDragItem] {
    if indexPath.section == 0 {
      if editing {
        guard indexPath.item < editTopItems.count else { return [] }
        let key = editTopItems[indexPath.item].key
        let item = UIDragItem(itemProvider: NSItemProvider(object: key as NSString))
        item.localObject = (0, key)
        return [item]
      } else {
        guard topCards.count > 1, indexPath.item < topCards.count else { return [] }
        let key = topCards[indexPath.item].key
        let item = UIDragItem(itemProvider: NSItemProvider(object: key as NSString))
        item.localObject = (0, key)
        return [item]
      }
    }

    if indexPath.section == 1 && !lists.isEmpty && (editing || lists.count > 1) && indexPath.item < lists.count {
      let id = lists[indexPath.item].id
      let item = UIDragItem(itemProvider: NSItemProvider(object: id as NSString))
      item.localObject = (1, id)
      return [item]
    }

    return []
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    dragPreviewParametersForItemAt indexPath: IndexPath
  ) -> UIDragPreviewParameters? {
    guard indexPath.section == 0 && !editing,
          let cell = collectionView.cellForItem(at: indexPath) else {
      return nil
    }
    let params = UIDragPreviewParameters()
    params.backgroundColor = .clear
    params.visiblePath = UIBezierPath(roundedRect: cell.contentView.bounds, cornerRadius: 16)
    return params
  }

  public func collectionView(_ collectionView: UICollectionView, dragSessionDidEnd session: UIDragSession) {
    flushPendingReloadIfNeeded()
  }

  // MARK: - UICollectionViewDropDelegate

  public func collectionView(
    _ collectionView: UICollectionView,
    dropSessionDidUpdate session: UIDropSession,
    withDestinationIndexPath destinationIndexPath: IndexPath?
  ) -> UICollectionViewDropProposal {
    guard collectionView.hasActiveDrag,
          let dragItem = session.items.first,
          let (sourceSection, keyOrId) = dragItem.localObject as? (Int, String) else {
      return UICollectionViewDropProposal(operation: .forbidden)
    }
    guard let dest = destinationIndexPath else {
      return UICollectionViewDropProposal(operation: .cancel)
    }
    if dest.section != sourceSection {
      if editing {
        // Allow dragging created lists from My Lists -> Top section to pin
        if sourceSection == 1 && dest.section == 0 {
          return UICollectionViewDropProposal(operation: .move, intent: .insertAtDestinationIndexPath)
        }
        // Allow dragging pinned lists from Top section -> My Lists to unpin (not smart lists)
        if sourceSection == 0 && dest.section == 1 && keyOrId.hasPrefix("list:") {
          return UICollectionViewDropProposal(operation: .move, intent: .insertAtDestinationIndexPath)
        }
      }
      return UICollectionViewDropProposal(operation: .forbidden)
    }
    return UICollectionViewDropProposal(operation: .move, intent: .insertAtDestinationIndexPath)
  }

  public func collectionView(_ collectionView: UICollectionView, dropSessionDidEnd session: UIDropSession) {
    flushPendingReloadIfNeeded()
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    performDropWith coordinator: UICollectionViewDropCoordinator
  ) {
    guard let item = coordinator.items.first,
          let sourceIndexPath = item.sourceIndexPath,
          let destinationIndexPath = coordinator.destinationIndexPath else {
      return
    }

    // Cross-section drop in Edit Mode: pin or unpin created lists
    if editing && sourceIndexPath.section != destinationIndexPath.section {
      if sourceIndexPath.section == 1 && destinationIndexPath.section == 0 {
        guard !lists.isEmpty, sourceIndexPath.item < lists.count else { return }
        let list = lists.remove(at: sourceIndexPath.item)
        let pinned = HomeEditTopRecord()
        pinned.key = "list:\(list.id)"
        pinned.kind = "list"
        pinned.label = list.name
        pinned.symbolName = list.symbolName
        pinned.badgeColor = list.color
        pinned.enabled = true
        let toIdx = max(0, min(editTopItems.count, destinationIndexPath.item))
        editTopItems.insert(pinned, at: toIdx)

        collectionView.performBatchUpdates {
          if lists.isEmpty {
            collectionView.reloadSections(IndexSet(integer: 1))
          } else {
            collectionView.deleteItems(at: [sourceIndexPath])
          }
          collectionView.insertItems(at: [IndexPath(item: toIdx, section: 0)])
        }
        coordinator.drop(item.dragItem, toItemAt: IndexPath(item: toIdx, section: 0))
        onPinList(["id": list.id, "toIndex": toIdx])
        return
      }

      if sourceIndexPath.section == 0 && destinationIndexPath.section == 1 {
        guard sourceIndexPath.item < editTopItems.count else { return }
        let moved = editTopItems[sourceIndexPath.item]
        guard moved.kind == "list" else { return }
        let wasEmpty = lists.isEmpty
        editTopItems.remove(at: sourceIndexPath.item)
        let unpinned = HomeListRowRecord()
        unpinned.id = String(moved.key.dropFirst("list:".count))
        unpinned.name = moved.label
        unpinned.symbolName = moved.symbolName
        unpinned.color = moved.badgeColor
        unpinned.count = 0
        let toIdx = max(0, min(lists.count, destinationIndexPath.item))
        lists.insert(unpinned, at: toIdx)

        collectionView.performBatchUpdates {
          collectionView.deleteItems(at: [sourceIndexPath])
          if wasEmpty {
            collectionView.reloadSections(IndexSet(integer: 1))
          } else {
            collectionView.insertItems(at: [IndexPath(item: toIdx, section: 1)])
          }
        }
        coordinator.drop(item.dragItem, toItemAt: IndexPath(item: toIdx, section: 1))
        onUnpinTopCard(["key": moved.key, "toIndex": toIdx])
        return
      }
      return
    }

    guard sourceIndexPath.section == destinationIndexPath.section else {
      return
    }

    let section = sourceIndexPath.section
    let fromIdx = sourceIndexPath.item
    var toIdx = destinationIndexPath.item

    if section == 0 {
      let count = editing ? editTopItems.count : topCards.count
      toIdx = max(0, min(count - 1, toIdx))
      if fromIdx == toIdx {
        coordinator.drop(item.dragItem, toItemAt: sourceIndexPath)
        return
      }

      if editing {
        let moved = editTopItems.remove(at: fromIdx)
        editTopItems.insert(moved, at: toIdx)
      } else {
        let moved = topCards.remove(at: fromIdx)
        topCards.insert(moved, at: toIdx)
      }

      collectionView.performBatchUpdates {
        collectionView.moveItem(at: sourceIndexPath, to: IndexPath(item: toIdx, section: section))
      }
      coordinator.drop(item.dragItem, toItemAt: IndexPath(item: toIdx, section: section))

      if editing {
        onReorderTop([
          "fromIndex": fromIdx,
          "toIndex": toIdx,
          "editing": true,
        ])
      } else {
        onReorderTop([
          "fromIndex": fromIdx,
          "toIndex": toIdx,
          "editing": false,
          "orderedKeys": topCards.map { $0.key },
        ])
      }
    } else if section == 1 && !lists.isEmpty {
      toIdx = max(0, min(lists.count - 1, toIdx))
      if fromIdx == toIdx {
        coordinator.drop(item.dragItem, toItemAt: sourceIndexPath)
        return
      }

      let moved = lists.remove(at: fromIdx)
      lists.insert(moved, at: toIdx)

      collectionView.performBatchUpdates {
        collectionView.moveItem(at: sourceIndexPath, to: IndexPath(item: toIdx, section: section))
      }
      coordinator.drop(item.dragItem, toItemAt: IndexPath(item: toIdx, section: section))

      onReorderLists([
        "fromIndex": fromIdx,
        "toIndex": toIdx,
      ])
    }
  }
}
