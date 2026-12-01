package com.g12.visitor.service;

import com.g12.visitor.common.ApplyStatus;
import com.g12.visitor.common.BizException;
import com.g12.visitor.entity.VisitorApply;
import com.g12.visitor.mapper.VisitorApplyMapper;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 预约超时扫描（每分钟一次）：
 * <ul>
 *   <li>待审核(0)且到访时间已过 → 自动取消(9)，动作 TIMEOUT；</li>
 *   <li>待到访(2)且离场时间已过仍未入场 → 标记超时未到访(5)，动作 NO_SHOW；</li>
 *   <li>已在场(3)且离场时间已过仍未登记离场 → 标记超时未离场(6)，动作 OVERTIME_LEAVE。</li>
 * </ul>
 * 状态流转走 ApplyStateService 的系统操作通道，操作人记为「系统」；
 * 单行冲突（并发下状态已被改动）直接跳过，不影响其他单。
 */
@Component
@RequiredArgsConstructor
public class ApplyTimeoutScheduler {

    private static final Logger log = LoggerFactory.getLogger(ApplyTimeoutScheduler.class);

    private final VisitorApplyMapper applyMapper;
    private final ApplyStateService stateService;

    @Scheduled(fixedRate = 60_000)
    public void sweepExpiredApplies() {
        LocalDateTime now = LocalDateTime.now();

        List<VisitorApply> pending = applyMapper.selectExpiredPending(now);
        for (VisitorApply apply : pending) {
            try {
                stateService.transitSystem(apply, ApplyStatus.PENDING, ApplyStatus.CLOSED,
                        "TIMEOUT", "预约到访时间已过，系统自动取消");
                log.info("预约 {} 待审核超时，已自动取消", apply.getId());
            } catch (BizException ignored) {
                // 状态已被他人改动，跳过
            }
        }

        List<VisitorApply> waiting = applyMapper.selectExpiredWaiting(now);
        for (VisitorApply apply : waiting) {
            try {
                stateService.transitSystem(apply, ApplyStatus.WAITING_VISIT, ApplyStatus.NO_SHOW,
                        "NO_SHOW", "超过预约离场时间仍未入场，标记超时未到访");
                log.info("预约 {} 待到访超时，标记未入场", apply.getId());
            } catch (BizException ignored) {
                // 状态已被他人改动，跳过
            }
        }

        List<VisitorApply> checkedIn = applyMapper.selectExpiredCheckedIn(now);
        for (VisitorApply apply : checkedIn) {
            try {
                stateService.transitSystem(apply, ApplyStatus.CHECKED_IN, ApplyStatus.LEFT_OVERTIME,
                        "OVERTIME_LEAVE", "超过预约离场时间仍未离场，标记超时未离场");
                log.info("预约 {} 已在场超时，标记未离场", apply.getId());
            } catch (BizException ignored) {
                // 状态已被他人改动，跳过
            }
        }
    }
}
