# Urban Company Checkout & Cart Framework Architecture (`com.urbanclap.checkoutcart`)

## 1. Executive Summary & Architectural Overview

The authentic Urban Company Android application (`com.urbanclap.urbanclap` v7.6.90) isolates its core catalog discovery, multi-tier navigation, cart mutations, and checkout bar logic into a specialized, decoupled library framework located under the package namespace:

```
com.urbanclap.checkoutcart
```

Extracted directly from `classes4.dex` (Dalvik Executable archive within `base.apk`), `com.urbanclap.checkoutcart` consists of **38 authentic classes** implementing a coordinated architectural pattern:

1. **Agnostic Market Coordination**: `MarketManager` decouples the presentation of product sections from UI widget implementations, coordinating item lists, cart state, category jump navigation, and sticky views.
2. **Two-Way Coordinated Scroll Engine**: A bidirectional synchronization loop connects the horizontal category jump bar (`NavigationHorizontalScroll`) with the vertical catalog feed (`RecyclerMarketManager`). Scrolling the vertical feed dynamically shifts the active navigation tab, while tapping a tab smoothly snaps the corresponding section header to the exact top of the viewport via an authentic `LinearSmoothScroller` subclass returning `SNAP_TO_START` (`-1`).
3. **Decoupled Cart Operations**: An atomic callback bridge (`CartCallback` -> `ICart`) routes item addition, incrementation, and decrementation events from view holders directly into transactional local Room persistence (`packageItems`).
4. **Sticky Bottom Checkout View**: Marker interfaces (`IStickyView`, `IStickyViewItem`) and container bindings (`RecyclerMarketView`) control the persistent bottom bar displaying real-time quantity summaries, bill subtotals, and navigation CTAs to customer request checkout journeys.

```
+---------------------------------------------------------------------------------------+
|                                    MarketManager                                      |
|  - List<Section>                    - INavigationBar              - ICart             |
|  - OnNavigationItemSelectCallback   - INavigationFactory          - IStickyView       |
+---------------------------------------------------------------------------------------+
            |                                         |                         |
            v                                         v                         v
+-----------------------+                 +-----------------------+   +-------------------+
| NavigationHorizontal- | <== Two-Way ==> | RecyclerMarketManager |   |  RecyclerMarket-  |
|         Scroll        |   Scroll Sync   | (RecyclerViewAdapter, |   |       View        |
|  (Category Jump Bar)  |                 |  LinearSmoothScroller)|   | (Sticky Bar Host) |
+-----------------------+                 +-----------------------+   +-------------------+
            |                                         |                         |
            |                                         v                         v
            |                             +-----------------------+   +-------------------+
            |                             | RecyclerItemViewHolder|   |    IStickyView    |
            |                             |   - increment()       |   | (Total Amount,    |
            |                             |   - decrement()       |   |  Checkout CTA)    |
            |                             +-----------------------+   +-------------------+
            |                                         |
            +-----------------------------------------+
                                  |
                                  v
                      +-----------------------+
                      |     CartCallback      |
                      |  (b: dec, c: inc)     |
                      +-----------------------+
                                  |
                                  v
                      +-----------------------+
                      |         ICart         |
                      |   (Room packageItems) |
                      +-----------------------+
```

---

## 2. Package Topology & Class Inventory

Decompiled Dalvik bytecode analysis of `classes4.dex` reveals the complete structural inventory of `com.urbanclap.checkoutcart`:

| Package Path | Class / Interface | Source File | Extends / Implements | Description |
|---|---|---|---|---|
| `frame_work/cart/` | `b` (`ICart`) | `ICart.java` | `Object` (Interface) | Core cart data source declaring item lookup and mutation methods |
| `frame_work/cart/` | `a` (`CartCallback`) | `CartCallback.java` | `Object` (Interface) | Listener interface for item add/increment and remove/decrement |
| `frame_work/market/` | `b` (`MarketManager`) | `MarketManager.java` | `Object`, `implements NavigationItemView$b` | Central orchestrator coordinating navigation, cart, and market sections |
| `frame_work/market/` | `b$a` (`MarketManager$Builder`) | `MarketManager.java` | `Object` | Fluent builder pattern configuring market parameters |
| `frame_work/market/` | `c` (`Section`) | `Section.java` | `Object` | Data model representing a named section containing a list of `ItemData` |
| `frame_work/market/` | `a` (`ItemData`) | `ItemData.java` | `Object` (Interface) | Data container holding SKU payload, layout type, and unique item ID |
| `frame_work/market/interfaces/` | `a` (`IItemViewHolder`) | `IItemViewHolder.java` | `Object` (Interface) | ViewHolder contract declaring `onBindView(Object itemData)` |
| `frame_work/market/interfaces/` | `b` (`IMarketView`) | `IMarketView.java` | `Object` (Interface) | Root layout contract governing top bar, content, and sticky bottom bar |
| `frame_work/market/interfaces/` | `c` (`MarketCallbacks`) | `MarketCallbacks.java` | `Object` (Interface) | Lifecycle callbacks for market visibility and section transitions |
| `frame_work/navigation_bar/` | `a` (`INavigationBar`) | `INavigationBar.java` | `Object` (Interface) | Top bar contract declaring view binding, selection, and clearing |
| `frame_work/navigation_bar/` | `b` (`INavigationFactory`) | `INavigationFactory.java` | `Object` (Interface) | Factory instantiating interactive navigation items |
| `frame_work/navigation_bar/` | `c` (`NavigationItemView`) | `NavigationItemView.java` | `FrameLayout` | Interactive category chip component displaying icon and category name |
| `frame_work/navigation_bar/` | `c$a` | `NavigationItemView.java` | `Object`, `implements View.OnClickListener` | Click dispatcher for category navigation chips |
| `frame_work/navigation_bar/` | `c$b` | `NavigationItemView.java` | `Object` (Interface) | Internal callback invoked when a navigation chip is clicked |
| `frame_work/navigation_bar/` | `d` (`NavigationItemViewHolder`)| `NavigationItemViewHolder.java` | `Object` | Base holder wrapping `NavigationItemView` and binding category data |
| `frame_work/navigation_bar/` | `e` (`OnNavigationItemSelectCallback`)| `OnNavigationItemSelectCallback.java` | `Object` (Interface) | Callback triggered when the active category tab changes |
| `frame_work/navigation_bar/` | `f` (`Routable`) | `Routable.java` | `Object` (Interface) | Contract providing route ID, view type, and payload |
| `frame_work/sticky/` | `a` (`IStickyView`) | `IStickyView.java` | `Object` (Interface) | Marker contract for floating sticky bottom view |
| `frame_work/sticky/` | `b` (`IStickyViewItem`) | `IStickyViewItem.java` | `Object` (Interface) | Marker contract for items pinned to the sticky container |
| `market_impl/recycler_view_market/` | `RecyclerMarketView` | `RecyclerMarketView.java` | `RelativeLayout`, `implements IMarketView` | Root container managing `RecyclerView`, navigation bar, and sticky views |
| `market_impl/recycler_view_market/` | `RecyclerItemFactory` | `RecyclerItemFactory.java` | `Object` | Factory creating specific `RecyclerItemViewHolder` instances |
| `market_impl/recycler_view_market/` | `a` (`ItemPool`) | `ItemPool.java` | `Object` | Flattened collection mapping multi-section models to flat adapter offsets |
| `market_impl/recycler_view_market/` | `b` (`ItemPoolObject`) | `ItemPoolObject.java` | `Object` | Tuple binding section identifier to an `ItemData` instance |
| `market_impl/recycler_view_market/` | `c` (`RecyclerItemViewHolder`)| `RecyclerItemViewHolder.java` | `RecyclerView.ViewHolder`, `implements IItemViewHolder` | Base ViewHolder binding cart callbacks to item add/decrement buttons |
| `market_impl/recycler_view_market/` | `d` (`RecyclerMarketManager`) | `RecyclerMarketManager.java` | `MarketManager`, `implements CartCallback` | Concrete Android RecyclerView market orchestrator |
| `market_impl/recycler_view_market/` | `d$a` (`MarketLinearSmoothScroller`)| `RecyclerMarketManager.java` | `LinearSmoothScroller` | Specialized scroller returning `SNAP_TO_START` for section header pinning |
| `market_impl/recycler_view_market/` | `d$b` | `RecyclerMarketManager.java` | `Object`, `implements RecyclerViewAdapter$b` | Internal scroll position adapter callback |
| `market_impl/recycler_view_market/` | `e` (`RecyclerViewAdapter`) | `RecyclerViewAdapter.java` | `RecyclerView.Adapter` | Specialized multi-type adapter rendering sections, items, and headers |
| `market_impl/recycler_view_market/` | `e$a` (`MarketScrollListener`) | `RecyclerViewAdapter.java` | `RecyclerView.OnScrollListener` | Scroll listener tracking visible items and triggering active tab updates |
| `market_impl/recycler_view_market/` | `e$b` | `RecyclerViewAdapter.java` | `Object` (Interface) | Adapter callback interface |
| `market_impl/recycler_view_market/` | `f` (`RecyclerViewScrollCallbacks`)| `RecyclerViewScrollCallbacks.java`| `Object`, `implements MarketCallbacks` | Dispatches scroll state changes, position jumps, and section arrivals |
| `utils/` | `DefaultCart` | `DefaultCart.java` | `Object`, `implements ICart` | In-memory reference implementation of `ICart` using a `Map` |
| `utils/` | `a` (`DefaultCartItem`) | `DefaultCartItem.java` | `Object` | In-memory cart item holding mutable integer quantity |
| `utils/` | `b` (`NavigationHorizontalScroll`)| `NavigationHorizontalScroll.java` | `HorizontalScrollView`, `implements INavigationBar` | Interactive horizontal category tab strip with smooth center-scroll |
| `utils/` | `b$a` (`CenterScrollRunnable`) | `NavigationHorizontalScroll.java` | `Object`, `implements Runnable` | Calculates horizontal scroll offset to center active category chip |
| `utils/` | `MarketUtils` | `MarketUtils.java` | `Object` | Static factory helper instantiating pre-configured `RecyclerView` instances |
| `utils/` | `SimpleRecyclerViewScrollCallbacks` | `SimpleRecyclerViewScrollCallbacks.java` | `Object`, `implements RecyclerViewScrollCallbacks` | Default no-op scroll listener stub |

---

## 3. Core Framework Abstractions

### 3.1 `ICart` and `CartCallback`

The cart state contract is defined cleanly through two interfaces:

```java
// package com.urbanclap.checkoutcart.frame_work.cart;

public interface ICart {
    boolean a(String itemId);                    // Decrement / Remove item
    boolean b(String itemId, Object payload);   // Increment / Add item
}

public interface CartCallback {
    boolean b(String itemId);                    // onDecrement(itemId)
    boolean c(String itemId, Object payload);   // onIncrement(itemId, payload)
}
```

The concrete `RecyclerMarketManager` implements `CartCallback`. When an item's quantity selector is interacted with in the catalog:
1. `RecyclerItemViewHolder.decrement(itemId)` calls `cartCallback.b(itemId)`.
2. `RecyclerItemViewHolder.increment(itemId, payload)` calls `cartCallback.c(itemId, payload)`.
3. `RecyclerMarketManager` intercepts the callback, dispatches to the underlying `ICart` instance (which in production connects to `PackageItemDao` Room persistence), and notifies the UI and sticky view.

### 3.2 `MarketManager` & Builder Pattern

`MarketManager` is the abstract controller uniting the catalog presentation components. It uses an authentic builder pattern (`MarketManager.Builder`):

```java
// package com.urbanclap.checkoutcart.frame_work.market;

public class MarketManager implements NavigationItemView.b {
    protected List<Section> a;                            // List of sections
    protected List<Object> b;                             // Raw items list
    protected INavigationBar c;                           // Category top navigation bar
    protected INavigationFactory d;                       // Factory for category chips
    protected ICart e;                                    // Cart implementation
    protected OnNavigationItemSelectCallback f;          // Navigation selection callback
    protected boolean g;                                  // Configuration flag

    protected MarketManager(Builder builder) {
        this.a = builder.a;
        this.c = builder.b;
        this.d = builder.c;
        this.e = builder.d;
        this.f = builder.e;
        this.g = builder.f;
    }

    public static class Builder {
        List<Section> a;
        INavigationBar b;
        INavigationFactory c;
        ICart d;
        OnNavigationItemSelectCallback e;
        boolean f;

        public Builder(List<Section> sections) {
            this.a = sections;
        }

        public Builder h(ICart cart) {
            this.d = cart;
            return this;
        }

        public Builder i(OnNavigationItemSelectCallback callback) {
            this.e = callback;
            return this;
        }

        public Builder j(INavigationBar navigationBar, INavigationFactory factory) {
            this.b = navigationBar;
            this.c = factory;
            return this;
        }
    }

    // Called when a category navigation chip is clicked
    @Override
    public void a(String sectionId) {
        h(sectionId); // Scroll / navigate to section
    }

    public abstract void h(String sectionId);
    public abstract void j();
    public abstract void k();
    public abstract void l();
}
```

### 3.3 Data Models: `Section` and `ItemData`

The catalog hierarchy is organized into distinct sections:

```java
// package com.urbanclap.checkoutcart.frame_work.market;

public class Section {
    public String a;               // sectionId / sectionTitle (e.g. "Haircut & Grooming")
    public List<ItemData> b;       // items within this section
    public IStickyViewItem c;      // optional sticky header item

    public Section(String sectionId, List<ItemData> items) {
        this.a = sectionId;
        this.b = items;
    }

    public Section(String sectionId, List<ItemData> items, IStickyViewItem stickyItem) {
        this.a = sectionId;
        this.b = items;
        this.c = stickyItem;
    }

    public String a() { return this.a; }
    public List<ItemData> b() { return this.b; }
}

public interface ItemData {
    Object a();     // SKU payload (e.g. NewPackageItemModel, Variant)
    int b();        // Layout / ViewType integer
    String c();     // unique itemId
}
```

---

## 4. Horizontal Category Navigation (`NavigationHorizontalScroll`)

The horizontal category jump bar resides above the product feed. In `com.urbanclap.checkoutcart`, this is implemented by `NavigationHorizontalScroll` (`com.urbanclap.checkoutcart.utils.b`), which extends Android's `HorizontalScrollView` and implements `INavigationBar`:

```
+-------------------------------------------------------------------------------+
|  [Haircut & Styling]   [Beard Grooming]   [Facial Care]   [Pedicure & Mani]   |
+-------------------------------------------------------------------------------+
           ^
       Active Tab
    (Centered via
CenterScrollRunnable)
```

### 4.1 Interface Contract: `INavigationBar`

```java
// package com.urbanclap.checkoutcart.frame_work.navigation_bar;

public interface INavigationBar {
    void a(int position);                              // Select tab at index
    void b(NavigationItemView navigationItemView);    // Add interactive tab view
    void clear();                                      // Remove all tab views
    ViewGroup getView();                               // Return root ViewGroup
}
```

### 4.2 Auto-Centering Algorithm (`CenterScrollRunnable`)

When an active tab is selected—either programmatically via vertical catalog scroll or by direct customer touch—`NavigationHorizontalScroll` calculates the necessary scroll delta to center the selected category chip horizontally on the screen:

```java
// package com.urbanclap.checkoutcart.utils;

public class NavigationHorizontalScroll extends HorizontalScrollView implements INavigationBar {
    public LinearLayout a;     // Container holding all NavigationItemView instances
    public int b;              // Screen width in pixels from DisplayMetrics

    public NavigationHorizontalScroll(Context context) {
        super(context);
        e(); // Initialize
    }

    private void e() {
        DisplayMetrics dm = getContext().getResources().getDisplayMetrics();
        this.b = dm.widthPixels;
        this.a = new LinearLayout(getContext());
        this.a.setOrientation(LinearLayout.HORIZONTAL);
        addView(this.a);
    }

    @Override
    public void a(int position) {
        f(position); // Trigger smooth center scroll
    }

    public void f(int position) {
        // Enqueue centering runnable on main UI loop
        postDelayed(new a(position), 100L);
    }

    // Inner Runnable: b$a
    public class a implements Runnable {
        private final int position;

        public a(int position) {
            this.position = position;
        }

        @Override
        public void run() {
            View child = NavigationHorizontalScroll.this.a.getChildAt(this.position);
            if (child != null) {
                // Calculate horizontal coordinate to place the center of child at screen midpoint
                int childCenter = child.getLeft() + (child.getWidth() / 2);
                int targetScrollX = childCenter - (NavigationHorizontalScroll.this.b / 2);
                NavigationHorizontalScroll.this.smoothScrollTo(targetScrollX, 0);
            }
        }
    }
}
```

---

## 5. Sticky Bottom Bar Framework (`frame_work/sticky`)

Urban Company's checkout conversion depends heavily on the floating sticky bottom view (`IStickyView`):

```
+-------------------------------------------------------------------------------+
| [ 2 Items | Rs. 849 ]                       [ View Cart / Proceed -> ]        |
+-------------------------------------------------------------------------------+
```

### 5.1 Architecture & Lifecycles
- `IStickyView` (`com.urbanclap.checkoutcart.frame_work.sticky.a`): Root marker interface defining the floating checkout bar.
- `IStickyViewItem` (`com.urbanclap.checkoutcart.frame_work.sticky.b`): Marker contract associated with specific `Section` objects or global cart summaries.
- `RecyclerMarketView` (`com.urbanclap.checkoutcart.market_impl.recycler_view_market.RecyclerMarketView`): RelativeLayout container hosting:
  1. `View a`: Top navigation bar (`NavigationHorizontalScroll`).
  2. `View b`: Main scrolling body (`RecyclerView`).
  3. `View c`: Bottom sticky view (`IStickyView`).

### 5.2 Visibility and Positioning
- `RecyclerMarketView.f(View v, RelativeLayout.LayoutParams lp)` anchors `View c` using `RelativeLayout.ALIGN_PARENT_BOTTOM`.
- `RecyclerMarketView.g(boolean hasTop, boolean hasBottom)` dynamically adds margin offsets to the `RecyclerView` equal to the height of the sticky bar, ensuring the last items in the lowest section are never obscured by the floating checkout card.
- When `packageItems` row count transitions from 0 to 1, `IStickyView` slides up with an entrance animation; when quantity drops to 0, it slides down.

---

## 6. RecyclerView Market Implementation (`RecyclerMarketManager`)

`RecyclerMarketManager` (`com.urbanclap.checkoutcart.market_impl.recycler_view_market.d`) is the concrete orchestrator powering Urban Company's Android service listings.

### 6.1 Flat Indexing via `ItemPool`

Because Android `RecyclerView.Adapter` expects a 1-dimensional flat list, while the catalog model is a 2-dimensional tree of `Section` -> `ItemData`, `ItemPool` (`com.urbanclap.checkoutcart.market_impl.recycler_view_market.a`) flattens and indexes all elements:

```java
// package com.urbanclap.checkoutcart.market_impl.recycler_view_market;

public class ItemPool {
    public List<ItemPoolObject> a; // Flat list of items and section headers

    public ItemPool(List<Section> sections) {
        this.a = new ArrayList<>();
        for (Section section : sections) {
            // Index section header at flat position
            this.a.add(new ItemPoolObject(section.a(), null));
            // Index section items
            for (ItemData item : section.b()) {
                this.a.add(new ItemPoolObject(section.a(), item));
            }
        }
    }

    public int c(String sectionId) {
        // Returns the flat adapter position of the section header
        for (int i = 0; i < this.a.size(); i++) {
            if (this.a.get(i).b().equals(sectionId) && this.a.get(i).a() == null) {
                return i;
            }
        }
        return -1;
    }

    public String e(int adapterPosition) {
        return this.a.get(adapterPosition).b(); // Returns sectionId for position
    }
}
```

### 6.2 Authentic Header Pinning Scroller (`LinearSmoothScroller` with `SNAP_TO_START`)

When a user taps a category chip in `NavigationHorizontalScroll`, `RecyclerMarketManager` must scroll the `RecyclerView` so that the target section header snaps cleanly to the very top of the screen.

Standard Android smooth scrolling often snaps to `SNAP_TO_ANY`, which stops as soon as the item becomes barely visible at the bottom of the screen. Urban Company explicitly overrides this behavior in `classes4.dex` subclass `d$a`:

```java
// package com.urbanclap.checkoutcart.market_impl.recycler_view_market;

public class RecyclerMarketManager extends MarketManager implements CartCallback {
    public RecyclerView h;
    public RecyclerView.LayoutManager i;
    public RecyclerView.SmoothScroller j;
    public ItemPool k;
    public RecyclerViewAdapter l;

    // Authentic inner subclass: d$a
    public class a extends LinearSmoothScroller {
        public a(Context context) {
            super(context);
        }

        // Bytecode inspection verified: opcodes [0x12, 0xf0, 0x0f, 0x00]
        // const/4 v0, -1 -> return v0
        @Override
        public int getVerticalSnapPreference() {
            return SNAP_TO_START; // Constant value: -1
        }
    }

    @Override
    public void h(String sectionId) {
        int targetPosition = this.k.c(sectionId);
        if (targetPosition != -1) {
            // Configure smooth scroller with target flat position
            this.j.setTargetPosition(targetPosition);
            this.i.startSmoothScroll(this.j);
        }
    }
}
```

By forcing `getVerticalSnapPreference() == SNAP_TO_START` (`-1`), the scroller continuously interpolates velocity until the top edge of the section header matches the top padding boundary of the `RecyclerView`.

### 6.3 Bidirectional Scroll Synchronization Loop

The relationship between the category tabs and the product list forms an active closed loop:

```
[Customer touches Category Tab]
            |
            v
  NavigationItemView.onClick()
            |
            v
  MarketManager.a(sectionId)
            |
            v
  RecyclerMarketManager.h(sectionId)
            |
            v
  LinearSmoothScroller.setTargetPosition()
            |
            v
  [RecyclerView scrolls to Section Header (SNAP_TO_START)]
            |
            v
  RecyclerViewAdapter$OnScrollListener.onScrolled()
            |
            v
  LinearLayoutManager.findFirstVisibleItemPosition()
            |
            v
  ItemPool.e(position) -> activeSectionId
            |
            v
  INavigationBar.a(activeSectionIndex)
            |
            v
  NavigationHorizontalScroll.f(activeSectionIndex)
            |
            v
  [Active Tab smoothly centers in Horizontal Bar]
```

To prevent scroll listener feedback recursion when a programmatic tab click initiates a scroll, `RecyclerMarketManager` maintains an internal scroll state flag (`d.p: boolean`). During smooth programmatic scrolling, scroll-triggered tab re-selection is throttled until the scroller settles into `RecyclerView.SCROLL_STATE_IDLE`.

---

## 7. Interaction Sequence & Mutation Flow

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant Chip as NavigationItemView
    participant Nav as NavigationHorizontalScroll
    participant Mgr as RecyclerMarketManager
    participant Scroller as LinearSmoothScroller
    participant RV as RecyclerView
    participant Adapter as RecyclerViewAdapter
    participant VH as RecyclerItemViewHolder
    participant Dao as PackageItemDao (Room)
    participant Sticky as IStickyView

    Customer->>Chip: Tap "Beard Grooming" Category
    Chip->>Mgr: onClick(sectionId="sec_beard")
    Mgr->>Scroller: setTargetPosition(flatPosition=14)
    Mgr->>RV: startSmoothScroll(scroller)
    Scroller->>RV: computeScrollVectorForPosition() -> Snap Top (-1)
    RV-->>Customer: Visual scroll to "Beard Grooming" Header
    
    RV->>Adapter: onScrolled()
    Adapter->>Nav: a(sectionIndex=2)
    Nav->>Nav: post(CenterScrollRunnable)
    Nav-->>Customer: Horizontally centers active tab

    Customer->>VH: Tap "+" on "Beard Trim Deluxe" SKU
    VH->>VH: increment("item_beard_02", payload)
    VH->>Mgr: cartCallback.c("item_beard_02", payload)
    Mgr->>Dao: UPDATE packageItems SET quantity = quantity + 1 WHERE itemId = ?
    Dao-->>Mgr: Success (New Quantity = 1)
    Mgr->>VH: onBindView(updatedState)
    Mgr->>Sticky: updateCartSummary(count=1, subtotal=299)
    Sticky-->>Customer: Slide-up sticky bar with "1 item | Rs. 299"
```

---

## 8. Architectural Implications for `urban-assist` (Web / Next.js)

To achieve feature parity with Urban Company's authentic mobile checkout framework in a Next.js / React / Tailwind architecture:

1. **Section Indexing Hook (`useMarketManager`)**:
   Implement an equivalent of `ItemPool` that flattens category arrays, indexing headers with standard HTML `id` targets (`id={`section-${sectionId}`}`).
2. **Coordinated Header Snapping (`useSmoothScroller`)**:
   Use CSS `scroll-margin-top: 5rem` on section headers and `scrollIntoView({ behavior: 'smooth', block: 'start' })` to mirror Dalvik's `SNAP_TO_START` behavior.
3. **Category Jump Bar Auto-Centering (`useCategoryBar`)**:
   Wrap category tabs in an `overflow-x-auto` container. When active tab changes, compute `tab.offsetLeft + (tab.offsetWidth / 2) - (container.offsetWidth / 2)` and call `container.scrollTo({ left: targetX, behavior: 'smooth' })`, reproducing `NavigationHorizontalScroll.CenterScrollRunnable`.
4. **Optimistic Sticky Cart Provider (`CartContext`)**:
   Back the sticky bottom view by client-side state synchronized to a Supabase `cart_items` table, reflecting quantity mutations instantaneously before network persistence settles.
