package com.g12.visitor.common;

/**
 * 角色常量与状态常量（与 docs/requirements.md 字典一致）。
 */
public final class RoleConstant {

    private RoleConstant() {
    }

    public static final String EMPLOYEE = "EMPLOYEE";
    public static final String AUDITOR = "AUDITOR";
    public static final String ADMIN = "ADMIN";
    /** 定时任务等系统操作的占位角色 */
    public static final String SYSTEM = "SYSTEM";
}
