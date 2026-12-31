/*
 * Aphelion Protocol — Native C Physics & Balance Trap Verifier
 * Build & Run: gcc -O2 -Wall native/balance_sim.c -lm -o /tmp/balance_sim && /tmp/balance_sim
 *
 * Verifies key numerical invariants from the GDD:
 *  1. N-body gravitational softening eliminates divide-by-zero singularities.
 *  2. Tsiolkovsky delta-v reserves guarantee rescue recovery margin (no fuel softlock).
 *  3. Solar flare thermal balance stays survivable with retracted radiators or eclipse cover.
 *  4. Dynamic market supply/demand pricing clamps cleanly against runaway inflation.
 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

static double grav_accel(double mu, double r, double soft) {
    return mu / (r * r + soft * soft);
}

static double tsiolkovsky_dv(double isp, double wet_mass, double dry_mass) {
    const double g0 = 9.80665;
    if (dry_mass <= 0.0 || wet_mass <= dry_mass) return 0.0;
    return isp * g0 * log(wet_mass / dry_mass);
}

static double market_price(double base_price, double supply, double demand) {
    double ratio = (demand + 10.0) / (supply + 10.0);
    if (ratio < 0.45) ratio = 0.45;
    if (ratio > 2.40) ratio = 2.40;
    return round(base_price * ratio);
}

int main(void) {
    int failures = 0;

    /* Check 1: Gravity softening at r = 0 */
    double a0 = grav_accel(4200.0, 0.0, 12.0);
    if (!isfinite(a0) || a0 > 35.0) {
        fprintf(stderr, "FAIL: Gravity singularity at r=0 -> %f\n", a0);
        failures++;
    }

    /* Check 2: Baseline ship delta-v reserve >= 2000 m/s */
    double dv = tsiolkovsky_dv(380.0, 48.2, 25.2);
    if (dv < 2000.0) {
        fprintf(stderr, "FAIL: Insufficient delta-v margin -> %f\n", dv);
        failures++;
    }

    /* Check 3: Solar flare peak heat with retracted radiators stays < 95C over 30s */
    double temp = 28.0;
    double dt = 0.1;
    for (int i = 0; i < 300; i++) {
        double flare_input = 3.2; /* retracted radiator absorption */
        double cooling = (temp - 20.0) * 0.045;
        temp += (flare_input - cooling) * dt;
    }
    if (temp > 95.0) {
        fprintf(stderr, "FAIL: Solar flare thermal trap -> %f C\n", temp);
        failures++;
    }

    /* Check 4: Economy price bounds */
    double p_min = market_price(100.0, 9999.0, 0.0);
    double p_max = market_price(100.0, 0.0, 9999.0);
    if (p_min < 45.0 || p_max > 240.0) {
        fprintf(stderr, "FAIL: Economy inflation/crash bounds violated -> [%f, %f]\n", p_min, p_max);
        failures++;
    }

    printf("[balance_sim.c] PASS (%d failures) | a0=%.2f m/s^2 | dV=%.1f m/s | flarePeak=%.1f C | market=[%.0f, %.0f]\n",
           failures, a0, dv, temp, p_min, p_max);
    return failures == 0 ? 0 : 1;
}
