package app.recreo.pagecurl

import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PageCurlModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PageCurl")

    // Shaders over a view came with Android 13
    Constant("available") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU }

    View(PageCurlView::class) {
      Events("onTurned")
      Prop("way") { view: PageCurlView, way: Int -> view.way = way }
      Prop("duration") { view: PageCurlView, ms: Int -> view.duration = ms.toLong() }
      Prop("paper") { view: PageCurlView, color: String -> view.paper = android.graphics.Color.parseColor(color) }
      OnViewDidUpdateProps { view: PageCurlView -> view.turn() }
    }
  }
}
