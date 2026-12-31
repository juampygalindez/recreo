package app.recreo.pagecurl

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Color
import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import android.os.Build
import android.view.animation.PathInterpolator
import androidx.annotation.RequiresApi
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/** Holds a leaf and rolls it over its left side. What is in it is drawn once: the shader bends that picture. */
class PageCurlView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  /** 1 rolls the leaf away, -1 unrolls it back, 0 leaves it flat. */
  var way = 0
  var duration = 700L
  var paper = Color.WHITE
  private val onTurned by EventDispatcher<Unit>()

  private var running = 0
  private var animator: ValueAnimator? = null
  private var shader: Any? = null

  /** 0 flat, 1 gone over the wire. */
  private var p = 0f

  fun turn() {
    if (way == running || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
    // One that is still in the air goes on from where it is
    val from = if (running != 0) p else if (way < 0) 1f else 0f
    running = way
    animator?.cancel()
    animator = null
    if (way == 0) {
      p = 0f
      setRenderEffect(null)
      return
    }
    p = from
    bend()
    animator = ValueAnimator.ofFloat(from, if (way > 0) 1f else 0f).also {
      it.duration = duration
      // Both ends are out of sight, so it hardly slows down there
      it.interpolator = PathInterpolator(0.25f, 0.15f, 0.55f, 0.95f)
      it.addUpdateListener { a ->
        p = a.animatedValue as Float
        bend()
      }
      it.addListener(object : AnimatorListenerAdapter() {
        private var stopped = false

        override fun onAnimationCancel(animation: Animator) {
          stopped = true
        }

        override fun onAnimationEnd(animation: Animator) {
          if (!stopped) onTurned(Unit)
        }
      })
      it.start()
    }
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    if (running != 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) bend()
  }

  override fun onDetachedFromWindow() {
    animator?.cancel()
    super.onDetachedFromWindow()
  }

  @RequiresApi(Build.VERSION_CODES.TIRAMISU)
  private fun bend() {
    if (width == 0 || height == 0) return
    val s = shader as? RuntimeShader ?: RuntimeShader(CURL).also { shader = it }
    s.setFloatUniform("size", width.toFloat(), height.toFloat())
    s.setFloatUniform("dp", resources.displayMetrics.density)
    s.setFloatUniform("p", p)
    s.setColorUniform("paper", paper)
    setRenderEffect(RenderEffect.createRuntimeShaderEffect(s, "leaf"))
  }
}

/**
 * The leaf goes round a cylinder that travels from its lower right corner to the wire. Seen from above, a point has
 * up to two layers of paper over it: the side that is written, going up, and its back, coming over. Each one is found
 * by unrolling the paper. `d` is how far a point is past the line where the leaf starts to go up.
 */
private const val CURL = """
uniform shader leaf;
uniform float2 size;
uniform float dp;
uniform float p;
layout(color) uniform half4 paper;

const float PI = 3.14159265;

// How far inside the leaf a point is; negative, how far out
float inside(float2 u) {
  float2 out_ = max(-u, u - size);
  float far = length(max(out_, 0.0));
  return far > 0.0 ? -far : -max(out_.x, out_.y);
}

half4 over(half4 top, half4 below) { return top + below * (1.0 - top.a); }

half4 main(float2 q) {
  // It is pulled from the corner, and straightens as it comes
  float t = mix(0.5, 0.1, p);
  float2 n = float2(cos(t), sin(t));
  float r = size.x * 0.13;
  float a = mix(dot(size, n), -r - 60.0 * dp, p);
  float d = dot(q, n) - a;
  float last = 1.0 - smoothstep(0.85, 1.0, p);

  // The shadow on the page below. A shader also paints out of its view, and the cover gets none
  half4 c = half4(0.0, 0.0, 0.0, 0.32 * exp(-max(d - r, 0.0) / (22.0 * dp)) * last * step(0.0, q.y));

  float x = clamp(d / r, 0.0, 1.0);
  float solid = clamp(r - d + 0.5, 0.0, 1.0);

  // The written side: flat, and then going up
  float2 u = q + n * (d > 0.0 ? r * asin(x) - d : 0.0);
  half4 front = leaf.eval(u) * solid * clamp(inside(u) + 0.5, 0.0, 1.0);
  front.rgb *= 1.0 - 0.35 * x;

  // Its back, coming over
  float s = d > 0.0 ? r * (PI - asin(x)) : PI * r - d;
  u = q + n * (s - d);
  float in_ = inside(u);
  if (d < r) front.rgb *= 1.0 - 0.3 * exp(min(in_, 0.0) / (12.0 * dp));
  c = over(front, c);

  // The ink shows through a little
  half4 back = mix(paper, leaf.eval(u), 0.1);
  back.rgb *= 1.0 - 0.09 * exp(min(d, 0.0) / (36.0 * dp)) - 0.24 * x * x;
  back *= solid * clamp(in_ + 0.5, 0.0, 1.0);
  return over(back, c);
}
"""
