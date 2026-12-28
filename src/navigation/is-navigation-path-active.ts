/** True when the current URL is the target route or one of its descendants. */
export function isNavigationPathActive(currentPath: string, targetPath: string): boolean {
    return currentPath === targetPath ||
        (targetPath !== '/' && currentPath.startsWith(`${targetPath}/`));
}
